/** PR brief — GET/POST /pulls/:id/brief (Testcontainers pg, mocked LLM/GitHub/blast). */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import { ConfigError } from '../src/platform/errors.js';
import * as t from '../src/db/schema.js';

/** A request-logger stand-in that records every structured log object (typed; no `any`). */
type CapLog = Record<'info' | 'error' | 'warn' | 'debug' | 'trace' | 'fatal', (obj: unknown) => void> & { child: () => CapLog };
function captureLogs(app: { addHook: (n: 'onRequest', fn: (req: { log: unknown }) => Promise<void>) => unknown }, records: Record<string, unknown>[]) {
  const cap = (obj: unknown) => { if (obj && typeof obj === 'object') records.push(obj as Record<string, unknown>); };
  app.addHook('onRequest', async (req) => {
    const log: CapLog = { info: cap, error: cap, warn: cap, debug: cap, trace: cap, fatal: cap, child: () => log };
    req.log = log;
  });
}

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const HUNK = 'XYZZY_HUNK';
const BRIEF = {
  summary: 'Adds rate limiting.',
  risks: [
    { kind: 'security', title: 'Config secret', explanation: 'A key is added.', severity: 'high', file_refs: ['src/config.ts:11'] },
    { kind: 'other', title: 'Invented', explanation: 'x', severity: 'low', file_refs: ['src/nope.ts'] },
  ],
  review_focus: [
    { file: './src/config.ts', line: 11, reason: 'Read first' },
    { file: 'src/nope.ts', line: 1, reason: 'Not in the PR' },
  ],
};
const BLAST = {
  blast: {
    summary: 'one symbol',
    changed_symbols: [{ name: 'f', file: 'src/config.ts', kind: 'function' }],
    downstream: [],
    stats: { symbols: 1, callers: 0, endpoints: 0, crons: 0 },
  },
  repoId: 'r',
  files: 1,
};

d('PR brief (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let seq = 0;
  let llm: MockLLMProvider;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  const makeApp = (o: { fixture?: unknown; github?: MockGitHubClient; blast?: unknown; nodeEnv?: 'test' | 'development'; llmOverride?: MockLLMProvider } = {}) =>
    buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: o.nodeEnv ?? 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        github: o.github ?? new MockGitHubClient(),
        blast: (o.blast ?? { get: async () => BLAST }) as never,
        llm: { openai: (llm = o.llmOverride ?? new MockLLMProvider('openai', { structuredBySchema: { PrBrief: o.fixture ?? BRIEF } })) },
      },
    });

  async function setupPr(body: string | null = 'Adds a limiter.', headSha = 'sha-1', workspace = workspaceId) {
    const name = `brief-${seq++}`;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: workspace, owner: 'acme', name, fullName: `acme/${name}` })
      .returning();
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId: workspace, repoId: repo!.id, number: 50, title: 'Add rate limiting', author: 'a', branch: 'f',
        base: 'main', headSha, additions: 1, deletions: 0, filesCount: 1, status: 'needs_review', body,
      })
      .returning();
    await pg.handle.db.insert(t.prFiles).values({ prId: pr!.id, path: 'src/config.ts', additions: 1, deletions: 0, patch: `+${HUNK}` });
    return pr!;
  }
  const post = (app: Awaited<ReturnType<typeof makeApp>>, id: string) => app.inject({ method: 'POST', url: `/pulls/${id}/brief` });
  const get = (app: Awaited<ReturnType<typeof makeApp>>, id: string) => app.inject({ method: 'GET', url: `/pulls/${id}/brief` });

  it('AC-1/2/3/13: GET null, POST filters refs and stores, GET returns it; a second POST replaces it with one call each', async () => {
    const app = await makeApp();
    const pr = await setupPr();
    expect((await get(app, pr.id)).json()).toBeNull();
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(200);
    const rec = res.json();
    expect(rec).toMatchObject({ pr_id: pr.id, stale: false, head_sha: 'sha-1', provider: 'openai', summary: 'Adds rate limiting.' });
    expect(rec.risks.risks).toHaveLength(1); // AC-10: the risk citing a file outside the PR is dropped
    expect(rec.review_focus).toEqual([{ file: 'src/config.ts', line: 11, reason: 'Read first' }]);
    expect((await get(app, pr.id)).json()).toMatchObject({ summary: 'Adds rate limiting.', stale: false });
    const calls = llm.calls.filter((c) => c.method === 'completeStructured');
    expect(calls).toHaveLength(1);
    const req = calls[0]!.req as { schemaName: string; maxRetries: number; timeoutMs: number; messages: { content: string }[] };
    expect(req).toMatchObject({ schemaName: 'PrBrief', maxRetries: 1, timeoutMs: 30_000 });
    expect(JSON.stringify(req.messages)).not.toContain(HUNK); // AC-6
    expect(JSON.stringify(req.messages)).toContain('src/config.ts');
    await post(app, pr.id);
    expect(llm.calls.filter((c) => c.method === 'completeStructured')).toHaveLength(2);
    await app.close();
  });

  it('AC-14: a stored brief for an older head sha is stale', async () => {
    const app = await makeApp();
    const pr = await setupPr();
    await post(app, pr.id);
    await pg.handle.db.update(t.pullRequests).set({ headSha: 'sha-2' }).where(eq(t.pullRequests.id, pr.id));
    expect((await get(app, pr.id)).json()).toMatchObject({ stale: true, head_sha: 'sha-1' });
    await app.close();
  });

  it('AC-15/20: missing inputs are listed; an issue that is a PR is skipped', async () => {
    const github = new MockGitHubClient({
      issues: { 7: 'error', 8: { number: 8, title: 'pr', body: '', state: 'open', is_pull_request: true } as never },
    });
    const app = await makeApp({ github, blast: { get: async () => ({ ...BLAST, blast: { ...BLAST.blast, degraded: true, reason: 'index_failed' } }) } });
    const pr = await setupPr('Fixes #7 and #8.');
    const rec = (await post(app, pr.id)).json();
    expect(rec.missing).toEqual(
      expect.arrayContaining([
        { input: 'intent', reason: 'not_detected' },
        { input: 'blast', reason: 'index_failed' },
        { input: 'issue', ref: 'acme/' + (await pg.handle.db.select().from(t.repos).where(eq(t.repos.id, pr.repoId)))[0]!.name + '#7', reason: 'not_found_or_forbidden' },
      ]),
    );
    expect(rec.missing.filter((m: { input: string }) => m.input === 'issue')).toHaveLength(1);
    await app.close();
  });

  it('AC-16/4: no usable provider key → 400 config_error and nothing is stored', async () => {
    const app = await makeApp();
    vi.spyOn(app.container, 'llm').mockRejectedValue(new ConfigError('OPENAI_API_KEY is not configured'));
    const pr = await setupPr();
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(400);
    expect(res.json().error?.code ?? res.json().code).toBe('config_error');
    expect((await get(app, pr.id)).json()).toBeNull();
    await app.close();
  });

  it('AC-18/FM11: a model failure → 502 brief_failed and the cached brief is untouched', async () => {
    const pr = await setupPr();
    const ok = await makeApp();
    await post(ok, pr.id);
    await ok.close();
    const app = await makeApp({ fixture: { bad: true } });
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(502);
    expect(JSON.stringify(res.json())).toContain('brief_failed');
    expect((await get(app, pr.id)).json()).toMatchObject({ summary: 'Adds rate limiting.' });
    await app.close();
  });

  it('AC-19: a second POST while one is running → 409 brief_in_progress; the lock is released afterwards', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: BRIEF } });
    const orig = slow.completeStructured.bind(slow);
    let entered = false;
    slow.completeStructured = (async (req: never) => { entered = true; await gate; return orig(req); }) as never;
    const app = await makeApp({ llmOverride: slow });
    const pr = await setupPr();
    const first = post(app, pr.id);
    await vi.waitFor(() => expect(entered).toBe(true)); // first holds the lock
    expect((await post(app, pr.id)).statusCode).toBe(409);
    release();
    expect((await first).statusCode).toBe(200);
    expect((await post(app, pr.id)).statusCode).toBe(200);
    await app.close();
  });

  it('AC-21: a PR outside the workspace or unknown → 404 on GET and POST', async () => {
    const [other] = await pg.handle.db.insert(t.workspaces).values({ name: 'other', slug: `o-${randomUUID()}` } as never).returning();
    const foreign = await setupPr('x', 'sha-1', other!.id);
    const app = await makeApp();
    for (const id of [foreign.id, randomUUID()]) {
      expect((await get(app, id)).statusCode).toBe(404);
      expect((await post(app, id)).statusCode).toBe(404);
    }
    await app.close();
  });

  it('FM10: a stored brief with an invalid shape reads as null (and a regenerate replaces it)', async () => {
    const app = await makeApp();
    const pr = await setupPr();
    await pg.handle.db.insert(t.prBrief).values({ prId: pr.id, json: { summary: 1 } });
    expect((await get(app, pr.id)).json()).toBeNull();
    expect((await post(app, pr.id)).statusCode).toBe(200);
    expect((await get(app, pr.id)).json()).toMatchObject({ summary: 'Adds rate limiting.' });
    await app.close();
  });

  it('AC-26/11: one log line with metadata only, no source or model text', async () => {
    const app = await makeApp();
    const records: Record<string, unknown>[] = [];
    captureLogs(app, records);
    const pr = await setupPr('BODY-MARKER-7f3a');
    await post(app, pr.id);
    const line = records.filter((r) => r.outcome === 'ok');
    expect(line).toHaveLength(1);
    expect(line[0]).toMatchObject({ prId: pr.id, provider: 'openai', tokensIn: 100, tokensOut: 50, droppedRisks: 1, droppedFocus: 1 });
    const dump = JSON.stringify(line[0]);
    expect(dump).not.toContain('BODY-MARKER-7f3a');
    expect(dump).not.toContain('Adds rate limiting.');
    await app.close();
  });

  it('AC-26/FM1: config_error and failed POSTs each write exactly one full log line', async () => {
    const records: Record<string, unknown>[] = [];
    const capture = (app: Awaited<ReturnType<typeof makeApp>>) => captureLogs(app, records);
    const pr = await setupPr();
    const cfg = await makeApp();
    capture(cfg);
    vi.spyOn(cfg.container, 'llm').mockRejectedValue(new ConfigError('no key'));
    await post(cfg, pr.id);
    await cfg.close();
    const bad = await makeApp({ fixture: { bad: true } });
    capture(bad);
    await post(bad, pr.id);
    await bad.close();
    const keys = ['prId', 'provider', 'model', 'attempts', 'components', 'tokensEst', 'tokensIn', 'tokensOut', 'costUsd', 'durationMs', 'missing', 'truncated', 'droppedRisks', 'droppedFocus', 'outcome'];
    for (const outcome of ['config_error', 'failed']) {
      const lines = records.filter((r) => r.outcome === outcome);
      expect(lines).toHaveLength(1);
      expect(Object.keys(lines[0]!)).toEqual(expect.arrayContaining(keys));
    }
    expect(records.find((r) => r.outcome === 'config_error')).toMatchObject({ attempts: 0, tokensIn: null, tokensOut: null, costUsd: null });
  });

  it('FM7: a throwing blast facade → missing {blast, unavailable}', async () => {
    const app = await makeApp({ blast: { get: async () => { throw new Error('boom'); } } });
    const pr = await setupPr();
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(200);
    expect(res.json().missing).toContainEqual({ input: 'blast', reason: 'unavailable' });
    await app.close();
  });

  it('AC-4: the model comes from the workspace risk_brief setting, else the default openai/gpt-4.1', async () => {
    const modelOf = () => (llm.calls.find((c) => c.method === 'completeStructured')!.req as { model: string }).model;
    const pr = await setupPr();
    const app = await makeApp();
    await post(app, pr.id);
    expect(modelOf()).toBe('gpt-4.1');
    await app.close();
    await pg.handle.db.insert(t.settings).values({ workspaceId, key: 'feature_models', value: { risk_brief: { provider: 'openai', model: 'x/y' } } });
    try {
      const app2 = await makeApp();
      const res = await post(app2, pr.id);
      expect(modelOf()).toBe('x/y');
      expect(res.json()).toMatchObject({ provider: 'openai', model: 'x/y' });
      await app2.close();
    } finally {
      await pg.handle.db.delete(t.settings).where(and(eq(t.settings.workspaceId, workspaceId), eq(t.settings.key, 'feature_models')));
    }
  });

  it('AC-20/FM5: github_not_configured when there is no GitHub token', async () => {
    const app = await makeApp();
    vi.spyOn(app.container, 'github').mockRejectedValue(new ConfigError('GITHUB_TOKEN is not configured'));
    const pr = await setupPr('Fixes #7.');
    const res = await post(app, pr.id);
    expect(res.statusCode).toBe(200); // optional source: the brief still generates
    expect(res.json().missing).toContainEqual(expect.objectContaining({ input: 'issue', reason: 'github_not_configured' }));
    await app.close();
  });

  it('AC-20/FM6: project-context docs report `not found` (clone without the file) and no_checkout (no clone)', async () => {
    const pr = await setupPr();
    const [agent] = await pg.handle.db
      .insert(t.agents)
      .values({ workspaceId, name: `brief-doc-${seq++}`, provider: 'openai', model: 'gpt-4.1', systemPrompt: 'x', contextPaths: ['docs/arch.md'] })
      .returning();
    const clone = await mkdtemp(join(tmpdir(), 'brief-clone-'));
    const app = await makeApp();
    try {
      const noCheckout = (await post(app, pr.id)).json();
      expect(noCheckout.missing).toContainEqual({ input: 'doc', reason: 'no_checkout' });
      await pg.handle.db.update(t.repos).set({ clonePath: clone }).where(eq(t.repos.id, pr.repoId));
      const notFound = (await post(app, pr.id)).json();
      expect(notFound.missing).toContainEqual({ input: 'doc', ref: 'docs/arch.md', reason: 'not found' });
    } finally {
      await app.close();
      await pg.handle.db.delete(t.agents).where(eq(t.agents.id, agent!.id));
      await rm(clone, { recursive: true, force: true });
    }
  });

  it('AC-15: with an unavailable blast a model ref to a blast-only file is dropped; with a healthy blast it is kept', async () => {
    const fixture = {
      summary: 's',
      risks: [{ kind: 'other', title: 'Blast only', explanation: 'x', severity: 'low', file_refs: ['src/blast-only.ts'] }],
      review_focus: [{ file: 'src/config.ts', line: 1, reason: 'in PR' }],
    };
    const blastWith = (extra: object) => ({
      get: async () => ({ ...BLAST, blast: { ...BLAST.blast, changed_symbols: [{ name: 'g', file: 'src/blast-only.ts', kind: 'function' }], ...extra } }),
    });
    const pr = await setupPr();
    const degraded = await makeApp({ fixture, blast: blastWith({ degraded: true, reason: 'index_failed' }) });
    const dropped = (await post(degraded, pr.id)).json();
    await degraded.close();
    expect(dropped.risks.risks).toHaveLength(0);
    expect(dropped.missing).toContainEqual({ input: 'blast', reason: 'index_failed' });
    const healthy = await makeApp({ fixture, blast: blastWith({}) });
    const kept = (await post(healthy, pr.id)).json();
    await healthy.close();
    expect(kept.risks.risks).toHaveLength(1);
  });

  it('AC-3: the stored pr_brief json equals the response (minus the computed stale flag)', async () => {
    const app = await makeApp();
    const pr = await setupPr();
    const { stale, ...rest } = (await post(app, pr.id)).json();
    expect(stale).toBe(false);
    const [row] = await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, pr.id));
    const { pr_id, ...storedRest } = rest;
    expect(pr_id).toBe(pr.id);
    expect(row!.json).toEqual(storedRest);
    await app.close();
  });

  it('FM11/EC-23: a PR deleted while the model call runs → 404 and nothing is stored', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const slow = new MockLLMProvider('openai', { structuredBySchema: { PrBrief: BRIEF } });
    const orig = slow.completeStructured.bind(slow);
    let entered = false;
    slow.completeStructured = (async (req: never) => { entered = true; await gate; return orig(req); }) as never;
    const app = await makeApp({ llmOverride: slow });
    const pr = await setupPr();
    const inflight = post(app, pr.id);
    await vi.waitFor(() => expect(entered).toBe(true));
    await pg.handle.db.delete(t.pullRequests).where(eq(t.pullRequests.id, pr.id));
    release();
    expect((await inflight).statusCode).toBe(404);
    expect(await pg.handle.db.select().from(t.prBrief).where(eq(t.prBrief.prId, pr.id))).toHaveLength(0);
    await app.close();
  });

  it('NFR-5: POST is rate limited at 10/min (rate-limit plugin active outside the test env)', async () => {
    const app = await makeApp({ nodeEnv: 'development' });
    const pr = await setupPr();
    const codes: number[] = [];
    for (let i = 0; i < 11; i++) codes.push((await post(app, pr.id)).statusCode);
    expect(codes.slice(0, 10).every((c) => c === 200)).toBe(true);
    expect(codes[10]).toBe(429);
    await app.close();
  });
});
