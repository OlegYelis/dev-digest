import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { waitForPrRuns } from './helpers/runs.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const DIFF = `diff --git a/src/a.ts b/src/a.ts
--- a/src/a.ts
+++ b/src/a.ts
@@ -1,2 +1,3 @@
 const a = 1;
+const b = 2;
 export { a };`;
const REVIEW = { verdict: 'comment', summary: 's', score: 50, findings: [] };
const INVARIANT = 'INVARIANT-7: every handler must release the lock in a finally block.';

/** LLM stub whose structured call blocks until `release()` (for the mid-run edit case). */
class GatedLLM extends MockLLMProvider {
  private gate!: () => void;
  private opened = new Promise<void>((r) => (this.gate = r));
  release = () => this.gate();
  override async completeStructured<T>(req: Parameters<MockLLMProvider['completeStructured']>[0]) {
    await this.opened;
    return super.completeStructured<T>(req as never) as never;
  }
}

d('Project Context in review runs (Testcontainers pg)', () => {
  let pg: PgFixture;
  let clone: string;
  let workspaceId: string;
  let seq = 0;

  const files: Record<string, string> = {
    'specs/architecture.md': `# Architecture\n${INVARIANT}\n`,
    'specs/b.md': 'Beta rules BODY-MARKER-B\n',
    'docs/big1.md': 'a'.repeat(50_000),
    'docs/big2.md': 'b'.repeat(50_000),
    'docs/big3.md': 'c'.repeat(50_000),
    'docs/big4.md': 'd'.repeat(50_000),
    'docs/blank.md': '   \n',
  };

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    clone = await mkdtemp(join(tmpdir(), 'dd-pcrun-'));
    for (const [rel, text] of Object.entries(files)) {
      await mkdir(join(clone, rel, '..'), { recursive: true });
      await writeFile(join(clone, rel), text);
    }
    const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
    await rm(clone, { recursive: true, force: true });
  });

  /** Fresh app per LLM stub so each test inspects its own calls. */
  async function appWith(stub: MockLLMProvider) {
    return buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: { git: new MockGitClient({ diff: DIFF }), github: new MockGitHubClient(), llm: { openai: stub } },
    });
  }

  async function setup(clonePath: string | null = clone) {
    const name = `pcrun-${seq++}`;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}`, clonePath })
      .returning();
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId, repoId: repo!.id, number: 1, title: 'T', author: 'a', branch: 'f', base: 'main',
        headSha: 'sha-1', additions: 1, deletions: 0, filesCount: 1, status: 'needs_review',
      })
      .returning();
    await pg.handle.db.insert(t.prFiles).values({ prId: pr!.id, path: 'src/a.ts', additions: 1, deletions: 0, patch: '@@ -1,2 +1,3 @@\n const a = 1;\n+const b = 2;\n export { a };' });
    return { repoId: repo!.id, prId: pr!.id };
  }

  async function mkAgent(a: FastifyInstance, paths: string[]) {
    const agent = (
      await a.inject({
        method: 'POST', url: '/agents',
        payload: { name: `pc-agent-${seq++}`, provider: 'openai', model: 'gpt-4o-mini', system_prompt: 'Review the diff.' },
      })
    ).json();
    if (paths.length) await a.inject({ method: 'PUT', url: `/agents/${agent.id}/context`, payload: { paths } });
    return agent as { id: string };
  }

  async function run(a: FastifyInstance, prId: string, agentId: string) {
    const res = await a.inject({ method: 'POST', url: `/pulls/${prId}/review`, payload: { agentId } });
    return res.json().runs[0].run_id as string;
  }

  async function trace(a: FastifyInstance, prId: string, runId: string) {
    await waitForPrRuns(pg.handle.db, prId, { expected: 1, timeoutMs: 30_000 });
    for (let i = 0; i < 400; i++) {
      const res = await a.inject({ method: 'GET', url: `/runs/${runId}/trace` });
      if (res.statusCode === 200) return res.json();
      await new Promise((r) => setTimeout(r, 25));
    }
    throw new Error('trace not saved');
  }

  const userPrompt = (stub: MockLLMProvider) =>
    (stub.calls.find((c) => c.method === 'completeStructured')!.req as { messages: { content: string }[] }).messages[1]!.content;
  const logMsgs = (tr: { log: { msg: string }[] }) => tr.log.map((l) => l.msg);

  it('R22/R38: the attached checkout text lands inside ## Project context (not from the PR diff)', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await appWith(stub);
    const { prId } = await setup();
    const agent = await mkAgent(a, ['specs/architecture.md', 'specs/b.md']);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    const prompt = userPrompt(stub);
    const section = prompt.slice(prompt.indexOf('## Project context'));
    expect(prompt).toContain('## Project context');
    expect(section).toContain(INVARIANT);
    expect(section).toContain('<untrusted source="project-context:specs/architecture.md">');
    expect(tr.specs_read).toEqual(['specs/architecture.md', 'specs/b.md']);
    expect(tr.specs_missing).toEqual([]);
    expect(tr.prompt_assembly.specs).toContain(INVARIANT);
    await a.close();
  });

  it('R27/R26: no attachments -> no section, specs null, specs_missing [], same LLM call count', async () => {
    const plain = new MockLLMProvider('openai', { structured: REVIEW });
    const withDocs = new MockLLMProvider('openai', { structured: REVIEW });
    const a1 = await appWith(plain);
    const p1 = await setup();
    const tr = await trace(a1, p1.prId, await run(a1, p1.prId, (await mkAgent(a1, [])).id));
    expect(userPrompt(plain)).not.toContain('## Project context');
    expect(tr.prompt_assembly.specs).toBeNull();
    expect(tr.specs_read).toEqual([]);
    expect(tr.specs_missing).toEqual([]);
    await a1.close();

    const a2 = await appWith(withDocs);
    const p2 = await setup();
    await trace(a2, p2.prId, await run(a2, p2.prId, (await mkAgent(a2, ['specs/b.md'])).id));
    expect(withDocs.calls.length).toBe(plain.calls.length);
    await a2.close();
  });

  it('R28/R34/R52/R59: skips are logged with reasons, sizes are logged, doc bodies are not', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await appWith(stub);
    const { prId } = await setup();
    const agent = await mkAgent(a, ['specs/b.md', 'specs/nope.md', 'docs/blank.md', 'specs/architecture.md']);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    const msgs = logMsgs(tr);
    expect(msgs).toContain('Project context: skipped specs/nope.md (not found)');
    expect(msgs).toContain('Project context: skipped docs/blank.md (empty)');
    expect(msgs.some((m) => /^Project context: specs\/b\.md \(~\d+ tokens\), specs\/architecture\.md \(~\d+ tokens\) \(~\d+ tokens\)$/.test(m))).toBe(true);
    expect(tr.specs_read).toEqual(['specs/b.md', 'specs/architecture.md']);
    expect(tr.specs_missing).toEqual(['specs/nope.md', 'docs/blank.md']);
    expect(msgs.join('\n')).not.toContain('BODY-MARKER-B');
    expect(msgs.join('\n')).not.toContain('INVARIANT-7');
    await a.close();
  });

  it('R30/R31: a 50k doc is truncated to 40k; the 4th 50k doc is over the total cap', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await appWith(stub);
    const { prId } = await setup();
    const agent = await mkAgent(a, ['docs/big1.md', 'docs/big2.md', 'docs/big3.md', 'docs/big4.md']);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    expect(tr.specs_read).toEqual(['docs/big1.md', 'docs/big2.md', 'docs/big3.md']);
    expect(tr.specs_missing).toEqual(['docs/big4.md']);
    expect(userPrompt(stub)).toContain('[… truncated: first 40000 of 50000 characters]');
    expect(logMsgs(tr)).toContain('Project context: skipped docs/big4.md (over total cap)');
    await a.close();
  });

  it('R29: a repo without a checkout logs one line and the run still completes', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await appWith(stub);
    const { prId } = await setup(null);
    const agent = await mkAgent(a, ['specs/b.md']);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    expect(logMsgs(tr)).toContain('Project context unavailable — repository has no checkout');
    expect(tr.specs_read).toEqual([]);
    expect(userPrompt(stub)).not.toContain('## Project context');
    await a.close();
  });

  it('R29: an unexpected reader failure degrades the run: no section, paths in specs_missing, one log line', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient({ diff: DIFF }),
        github: new MockGitHubClient(),
        llm: { openai: stub },
        projectContext: { readForRun: async () => { throw new Error('boom SECRET-TEXT'); } } as never,
      },
    });
    const { prId } = await setup();
    const agent = await mkAgent(a, ['specs/b.md']);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    expect(logMsgs(tr)).toContain('Project context unavailable — could not read documents');
    expect(JSON.stringify(tr.log)).not.toContain('SECRET-TEXT');
    expect(tr.specs_read).toEqual([]);
    expect(tr.specs_missing).toEqual(['specs/b.md']);
    expect(userPrompt(stub)).not.toContain('## Project context');
    await a.close();
  });

  it('R43/R51: an edited doc injects the edited text and is labelled (edited)', async () => {
    const stub = new MockLLMProvider('openai', { structured: REVIEW });
    const a = await appWith(stub);
    const { repoId, prId } = await setup();
    const agent = await mkAgent(a, ['specs/b.md']);
    const put = await a.inject({ method: 'PUT', url: `/repos/${repoId}/context/doc`, payload: { path: 'specs/b.md', content: 'EDITED-TEXT-ONLY' } });
    expect(put.statusCode).toBe(200);
    const tr = await trace(a, prId, await run(a, prId, agent.id));
    expect(userPrompt(stub)).toContain('EDITED-TEXT-ONLY');
    expect(userPrompt(stub)).not.toContain('BODY-MARKER-B');
    expect(logMsgs(tr).some((m) => m.startsWith('Project context: specs/b.md (edited) (~'))).toBe(true);
    await a.close();
  });

  it('R32/R33: attachments changed mid-run do not affect the running run', async () => {
    const gated = new GatedLLM('openai', { structured: REVIEW });
    const a = await appWith(gated);
    const { prId } = await setup();
    const agent = await mkAgent(a, ['specs/b.md']);
    const runId = await run(a, prId, agent.id);
    await new Promise((r) => setTimeout(r, 300));
    await a.inject({ method: 'PUT', url: `/agents/${agent.id}/context`, payload: { paths: ['specs/architecture.md'] } });
    gated.release();
    const tr = await trace(a, prId, runId);
    expect(tr.specs_read).toEqual(['specs/b.md']);
    await a.close();
  });
});
