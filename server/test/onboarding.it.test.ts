import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import type { StructuredRequest, StructuredResult } from '../src/vendor/shared/adapters.js';
import { OnboardingService } from '../src/modules/onboarding/service.js';
import type { RepoIntel } from '../src/modules/repo-intel/types.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const NARRATIVE = {
  sections: [
    {
      kind: 'architecture',
      body: 'API in `src/server.ts`. See [ghost](src/ghost.ts) and [evil](https://evil.example).',
      diagram: 'graph TD; A-->B',
      links: [{ label: 'server', path: 'src/server.ts' }, { label: 'ghost', path: 'src/ghost.ts' }],
      items: [],
      commands: [],
    },
    {
      kind: 'local_run',
      body: 'Run it.',
      diagram: null,
      links: [],
      items: [],
      commands: ['pnpm dev', 'pnpm start', 'pnpm dev; rm -rf ~'],
    },
  ],
};

/** Mock whose structured call can be held, failed or never resolved. */
class ScriptedLLM extends MockLLMProvider {
  mode: 'ok' | 'throw' | 'hang' | 'defer' = 'ok';
  started = false;
  release: () => void = () => {};
  private gate = new Promise<void>((r) => (this.release = r));
  async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    this.started = true;
    if (this.mode === 'throw') {
      this.calls.push({ method: 'completeStructured', req });
      throw new Error('model down');
    }
    if (this.mode === 'hang') {
      this.calls.push({ method: 'completeStructured', req });
      return new Promise<never>(() => {});
    }
    const res = await super.completeStructured(req);
    if (this.mode === 'defer') await this.gate;
    return res;
  }
  get callCount(): number {
    return this.calls.filter((c) => c.method === 'completeStructured').length;
  }
}

const until = async (cond: () => boolean) => {
  for (let i = 0; i < 400 && !cond(); i += 1) await new Promise((r) => setTimeout(r, 10));
  expect(cond()).toBe(true);
};

d('Onboarding tour API (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let clone: string;
  let seq = 0;
  const apps: FastifyInstance[] = [];

  const makeApp = async (opts: {
    llm?: MockLLMProvider;
    secrets?: { get: () => Promise<string | undefined> };
    flag?: boolean;
    repoIntel?: RepoIntel;
  } = {}) => {
    const llm = opts.llm ?? new ScriptedLLM('openai', { structured: NARRATIVE });
    const app = await buildApp({
      config: loadConfig({
        ...process.env,
        NODE_ENV: 'test',
        REPO_INTEL_ENABLED: opts.flag === false ? 'false' : 'true',
      } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient(),
        github: new MockGitHubClient(),
        ...(opts.secrets ? { secrets: opts.secrets as never, llm: { openai: llm } } : { llm: { openrouter: llm } }),
        ...(opts.repoIntel ? { repoIntel: opts.repoIntel } : {}),
      },
    });
    apps.push(app);
    return { app, llm: llm as ScriptedLLM };
  };

  const mkRepo = async (clonePath: string | null, index: 'full' | 'partial' | 'failed' | 'none' = 'full') => {
    const name = `onb-${seq++}`;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}`, clonePath })
      .returning();
    const repoId = repo!.id;
    if (index !== 'none') {
      await pg.handle.db.insert(t.repoIndexState).values({
        repoId, lastIndexedSha: 'abc123', indexerVersion: 1, status: index, filesIndexed: 4, filesSkipped: 1,
      });
    }
    if (index === 'full' || index === 'partial') {
      const rank = (p: string, r: number, pc: number) => ({ repoId, filePath: p, pagerank: r, hotness: 0, rank: r, percentile: pc });
      await pg.handle.db.insert(t.fileRank).values([
        rank('src/a.ts', 0.5, 97), rank('src/b.ts', 0.3, 80), rank('src/server.ts', 0.2, 60), rank('src/x.test.ts', 0.9, 99),
      ]);
      await pg.handle.db.insert(t.fileEdges).values([
        { repoId, fromFile: 'src/server.ts', toFile: 'src/a.ts' },
        { repoId, fromFile: 'src/b.ts', toFile: 'src/a.ts' },
        { repoId, fromFile: 'src/server.ts', toFile: 'src/b.ts' },
      ]);
      await pg.handle.db.insert(t.fileFacts).values({ repoId, filePath: 'src/server.ts', endpoints: ['GET /health'] });
    }
    return repoId;
  };
  const rows = async (repoId: string) =>
    (await pg.handle.db.select().from(t.onboarding).where(eq(t.onboarding.repoId, repoId))).length;
  const gen = (app: FastifyInstance, repoId: string) =>
    app.inject({ method: 'POST', url: `/repos/${repoId}/onboarding/generate` });
  const getTour = (app: FastifyInstance, repoId: string) =>
    app.inject({ method: 'GET', url: `/repos/${repoId}/onboarding` });
  const section = (body: { sections: { kind: string }[] }, kind: string) =>
    body.sections.find((s) => s.kind === kind) as Record<string, any>;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
    clone = await mkdtemp(join(tmpdir(), 'dd-onb-'));
    await mkdir(join(clone, 'src'), { recursive: true });
    await writeFile(join(clone, 'package.json'), JSON.stringify({ scripts: { dev: 'tsx src/server.ts' } }));
    await writeFile(join(clone, 'README.md'), '# Acme\n');
    for (const f of ['a', 'b', 'server', 'x.test']) await writeFile(join(clone, 'src', `${f}.ts`), '// code\n');
  }, 120_000);
  afterAll(async () => {
    await Promise.all(apps.map((a) => a.close()));
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
  });

  it('AC-28/15/21/23/24/36/35, NFR-2, F2: full tour from one call; deterministic lists kept, invented content filtered', async () => {
    const { app, llm } = await makeApp();
    const repoId = await mkRepo(clone);
    const res = await gen(app, repoId);
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ status: 'full', reason: null, index_reason: null, index_sha: 'abc123', files_indexed: 4, files_skipped: 1, hotness_available: false });
    expect(llm.callCount).toBe(1);
    const req = llm.calls[0]!.req as StructuredRequest<unknown>;
    expect(req).toMatchObject({ timeoutMs: 60_000, maxRetries: 1, schemaName: 'OnboardingNarrative' });
    expect(body.sections.map((s: { kind: string }) => s.kind)).toEqual([
      'architecture', 'critical_paths', 'local_run', 'reading_path', 'first_tasks',
    ]);
    // reading path: rank order, test file excluded, distinct importers
    const reading = section(body, 'reading_path').files;
    expect(reading.map((f: { path: string }) => f.path)).toEqual(['src/a.ts', 'src/b.ts', 'src/server.ts']);
    expect(reading[0]).toMatchObject({ percentile: 97, importers: 2 });
    expect(section(body, 'critical_paths').files.length).toBeGreaterThan(0);
    // merge filters
    const arch = section(body, 'architecture');
    expect(arch.links).toEqual([{ label: 'server', path: 'src/server.ts' }]);
    expect(arch.body).toContain('ghost');
    expect(arch.body).not.toContain('src/ghost.ts');
    expect(arch.body).not.toContain('evil.example');
    expect(section(body, 'local_run').commands).toEqual(['pnpm run dev']);
    // the routes made it into the prompt as untrusted facts
    const user = req.messages.find((m) => m.role === 'user')!.content as string;
    expect(user).toContain('GET /health');
    expect(user).toContain('<untrusted source="routes"');
  });

  it('AC-48: one row per repo; GET never calls the LLM; 404 before generation', async () => {
    const { app, llm } = await makeApp();
    const repoId = await mkRepo(clone);
    expect((await getTour(app, repoId)).statusCode).toBe(404);
    await gen(app, repoId);
    await gen(app, repoId);
    expect(await rows(repoId)).toBe(1);
    const before = llm.callCount;
    const res = await getTour(app, repoId);
    expect(res.statusCode).toBe(200);
    expect(res.json().status).toBe('full');
    expect(llm.callCount).toBe(before);
  });

  it('AC-49: deleting the repo removes the tour', async () => {
    const { app } = await makeApp();
    const repoId = await mkRepo(clone);
    await gen(app, repoId);
    await pg.handle.db.delete(t.repos).where(eq(t.repos.id, repoId));
    expect((await getTour(app, repoId)).statusCode).toBe(404);
    expect(await rows(repoId)).toBe(0);
  });

  it('AC-50: no checkout (null path or removed dir) → 409 no_checkout, no LLM, nothing stored', async () => {
    const { app, llm } = await makeApp();
    for (const path of [null, join(clone, 'does-not-exist')]) {
      const repoId = await mkRepo(path);
      const res = await gen(app, repoId);
      expect(res.statusCode).toBe(409);
      expect(res.json().error.code).toBe('no_checkout');
      expect(await rows(repoId)).toBe(0);
    }
    expect(llm.callCount).toBe(0);
  });

  it('AC-52/15: failed index → skeleton, no LLM, reason index_unavailable + index_reason', async () => {
    const { app, llm } = await makeApp();
    const repoId = await mkRepo(clone, 'failed');
    await pg.handle.db.update(t.repoIndexState).set({ status: 'failed' }).where(eq(t.repoIndexState.repoId, repoId));
    const body = (await gen(app, repoId)).json();
    expect(llm.callCount).toBe(0);
    expect(body).toMatchObject({ status: 'skeleton', reason: 'index_unavailable' });
    expect(typeof body.index_reason).toBe('string');
    expect(section(body, 'reading_path').unavailable).toBe(body.index_reason);
    expect(section(body, 'first_tasks').body).toMatch(/LLM step/);
  });

  it('AC-52: no index row at all → skeleton with no_data', async () => {
    const { app, llm } = await makeApp();
    const body = (await gen(app, await mkRepo(clone, 'none'))).json();
    expect(llm.callCount).toBe(0);
    expect(body).toMatchObject({ status: 'skeleton', reason: 'index_unavailable', index_reason: 'no_data' });
  });

  it('AC-29: partial index → LLM narrative, status partial', async () => {
    const { app, llm } = await makeApp();
    const body = (await gen(app, await mkRepo(clone, 'partial'))).json();
    expect(llm.callCount).toBe(1);
    expect(body.status).toBe('partial');
  });

  it('AC-27: flag off with a stale full row → LLM narrative, graph sections unavailable flag_off', async () => {
    const { app, llm } = await makeApp({ flag: false });
    const body = (await gen(app, await mkRepo(clone))).json();
    expect(llm.callCount).toBe(1);
    expect(body).toMatchObject({ status: 'full', index_reason: 'flag_off' });
    expect(section(body, 'reading_path')).toMatchObject({ unavailable: 'flag_off', files: [] });
    expect(section(body, 'critical_paths').unavailable).toBe('flag_off');
  });

  it('EC-14/EC-3: full index with only test files ranked → graph sections unavailable no_data, other sections still produced', async () => {
    const { app, llm } = await makeApp();
    const repoId = await mkRepo(clone, 'none');
    await pg.handle.db.insert(t.repoIndexState).values({
      repoId, lastIndexedSha: 'abc123', indexerVersion: 1, status: 'full', filesIndexed: 1, filesSkipped: 0,
    });
    await pg.handle.db.insert(t.fileRank).values({ repoId, filePath: 'src/x.test.ts', pagerank: 0.9, hotness: 0, rank: 0.9, percentile: 99 });
    const body = (await gen(app, repoId)).json();
    expect(llm.callCount).toBe(1);
    expect(section(body, 'reading_path')).toMatchObject({ unavailable: 'no_data', files: [] });
    expect(section(body, 'critical_paths')).toMatchObject({ unavailable: 'no_data', files: [] });
    for (const kind of ['architecture', 'local_run', 'first_tasks']) expect(section(body, kind)).toBeTruthy();
  });

  it('AC-30: no API key → skeleton no_api_key, no model call', async () => {
    const sentinel = new ScriptedLLM('openai', { structured: NARRATIVE });
    // only the openai sentinel is injected: the default feature provider (openrouter) has no key
    const { app } = await makeApp({ llm: sentinel, secrets: { get: async () => undefined } });
    const body = (await gen(app, await mkRepo(clone))).json();
    expect(body).toMatchObject({ status: 'skeleton', reason: 'no_api_key' });
    expect(sentinel.callCount).toBe(0);
  });

  it('AC-31/FM6: failing model → skeleton llm_failed; a fixture the schema rejects does too', async () => {
    const thrower = new ScriptedLLM('openai', { structured: NARRATIVE });
    thrower.mode = 'throw';
    const a = await makeApp({ llm: thrower });
    const body = (await gen(a.app, await mkRepo(clone))).json();
    expect(body).toMatchObject({ status: 'skeleton', reason: 'llm_failed' });

    const bad = await makeApp({ llm: new ScriptedLLM('openai', { structured: {} }) });
    const body2 = await gen(bad.app, await mkRepo(clone));
    expect(body2.json()).toMatchObject({ status: 'skeleton', reason: 'llm_failed' });
  });

  it('EC-9: regenerating with a failing model replaces a full tour with a skeleton (still one row)', async () => {
    const llm = new ScriptedLLM('openai', { structured: NARRATIVE });
    const { app } = await makeApp({ llm });
    const repoId = await mkRepo(clone);
    const first = (await gen(app, repoId)).json();
    expect(first.status).toBe('full');
    llm.mode = 'throw';
    await new Promise((r) => setTimeout(r, 5));
    const second = (await gen(app, repoId)).json();
    expect(second).toMatchObject({ status: 'skeleton', reason: 'llm_failed' });
    expect(new Date(second.generated_at).getTime()).toBeGreaterThan(new Date(first.generated_at).getTime());
    expect(await rows(repoId)).toBe(1);
    expect((await getTour(app, repoId)).json().status).toBe('skeleton');
  });

  it('F1: a model that never answers is cut off by the service timeout → llm_failed', async () => {
    const llm = new ScriptedLLM('openai', { structured: NARRATIVE });
    llm.mode = 'hang';
    const { app } = await makeApp({ llm });
    const repoId = await mkRepo(clone);
    const svc = new OnboardingService(app.container, { llmTimeoutMs: 50 });
    const out = await svc.generate(workspaceId, repoId, { warn: () => undefined });
    expect(out).toMatchObject({ status: 'skeleton', reason: 'llm_failed' });
  });

  it('AC-9: a second POST while one is running → 409 in_progress; the first still completes', async () => {
    const llm = new ScriptedLLM('openai', { structured: NARRATIVE });
    llm.mode = 'defer';
    const { app } = await makeApp({ llm });
    const repoId = await mkRepo(clone);
    const first = gen(app, repoId);
    await until(() => llm.started);
    const second = await gen(app, repoId);
    expect(second.statusCode).toBe(409);
    expect(second.json().error.code).toBe('in_progress');
    llm.release();
    expect((await first).statusCode).toBe(200);
    expect(llm.callCount).toBe(1);
  });

  it('EC-10/F4: repo deleted while the model call is held → 404, nothing stored', async () => {
    const llm = new ScriptedLLM('openai', { structured: NARRATIVE });
    llm.mode = 'defer';
    const { app } = await makeApp({ llm });
    const repoId = await mkRepo(clone);
    const pending = gen(app, repoId);
    await until(() => llm.started);
    await pg.handle.db.delete(t.repos).where(eq(t.repos.id, repoId));
    llm.release();
    expect((await pending).statusCode).toBe(404);
    expect(await rows(repoId)).toBe(0);
  });

  it('F3: a generation that throws releases the in-flight lock (500, then 200 — not 409)', async () => {
    const real = (await makeApp()).app.container.repoIntel;
    let broken = true;
    const flaky = new Proxy({} as RepoIntel, {
      get: (_, k: string) =>
        k === 'getIndexState' && broken
          ? async () => {
              throw new Error('index read failed');
            }
          : (real as never as Record<string, (...a: unknown[]) => unknown>)[k]!.bind(real),
    });
    const { app } = await makeApp({ repoIntel: flaky });
    const repoId = await mkRepo(clone);
    expect((await gen(app, repoId)).statusCode).toBe(500);
    broken = false;
    expect((await gen(app, repoId)).statusCode).toBe(200);
  });
});
