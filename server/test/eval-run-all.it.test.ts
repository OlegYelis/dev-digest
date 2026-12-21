// Covers (R31 / AC-48): POST /eval-runs/run-all over a real DB reports one started run and
// the agents that could not start (no cases, run already active) as skipped with a reason.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const DIFF = ['diff --git a/src/a.ts b/src/a.ts', '--- a/src/a.ts', '+++ b/src/a.ts', '@@ -1,2 +1,3 @@', ' one', '+two', ' three'].join('\n');

d('eval run-all', () => {
  let pg: PgFixture;
  let app: Awaited<ReturnType<typeof buildApp>>;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const config = loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);
    const llm = new MockLLMProvider('openai', { structured: { verdict: 'comment', summary: 's', score: 50, findings: [] } });
    app = await buildApp({ config, db: pg.handle.db, overrides: { git: new MockGitClient(), github: new MockGitHubClient(), llm: { openai: llm } } });
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
  });

  it('3 agents (one without cases, one busy) -> 1 started, those 2 skipped', async () => {
    const mk = async (name: string) =>
      (await app.inject({ method: 'POST', url: '/agents', payload: { name, provider: 'openai', model: 'gpt-4o-mini', system_prompt: 'x' } })).json().id as string;
    const [ready, empty, busy] = [await mk('ra-ready'), await mk('ra-empty'), await mk('ra-busy')];
    const mkCase = (agent: string) =>
      app.inject({
        method: 'POST',
        url: '/eval-cases',
        payload: { owner_kind: 'agent', owner_id: agent, name: 'c', input_diff: DIFF, expected_output: [{ expectation: 'must_find', file: 'src/a.ts', start_line: 2 }] },
      });
    await mkCase(ready);
    await mkCase(busy);
    const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
    await pg.handle.db.insert(t.evalSuiteRuns).values({
      workspaceId: ws!.id, ownerKind: 'agent', ownerId: busy, scope: 'full', status: 'running',
      agentVersion: 1, provider: 'openai', model: 'm', configSnapshot: {}, datasetVersion: 0,
    });

    const res = await app.inject({ method: 'POST', url: '/eval-runs/run-all' });
    expect(res.statusCode).toBe(200);
    const out = res.json();
    expect(out.started).toEqual(expect.arrayContaining([{ run_id: expect.any(String), owner_id: ready }]));
    // The seeded Test Quality Reviewer ships a curated case set (docs/demo/eval-cases), so it is never
    // skipped as no_cases; it starts or, with no OpenRouter key (CI), is skipped as no_key.
    const agents = (await app.inject({ method: 'GET', url: '/agents' })).json() as Array<{ id: string; name: string }>;
    const tq = agents.find((a) => a.name === 'Test Quality Reviewer')!.id;
    expect(out.skipped).not.toEqual(expect.arrayContaining([expect.objectContaining({ owner_id: tq, reason: 'no_cases' })]));
    expect(out.started.map((s: { owner_id: string }) => s.owner_id)).not.toEqual(expect.arrayContaining([empty]));
    expect(out.started.map((s: { owner_id: string }) => s.owner_id)).not.toEqual(expect.arrayContaining([busy]));
    // The other seeded agents have no cases, so they are skipped as no_cases too.
    expect(out.skipped).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ owner_id: empty, reason: 'no_cases' }),
        expect.objectContaining({ owner_id: busy, reason: 'in_progress' }),
      ]),
    );
  });
});
