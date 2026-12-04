import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { waitForPrRuns } from './helpers/runs.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockGitClient, MockGitHubClient, MockLLMProvider } from '../src/adapters/mocks.js';
import { ConfigError } from '../src/platform/errors.js';
import * as t from '../src/db/schema.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const DIFF = `diff --git a/src/config.ts b/src/config.ts
--- a/src/config.ts
+++ b/src/config.ts
@@ -10,3 +10,4 @@
   port: 3000,
+  stripeKey: "sk_live_xxx",
   redisUrl: x,`;

const INTENT = {
  intent: 'Add rate limiting',
  in_scope: ['rate limiter'],
  out_of_scope: ['billing'],
  risk_areas: [{ label: 'config secrets', kind: 'security' }],
};

const finding = (id: string, scope: string) => ({
  id, severity: 'CRITICAL', category: 'bug', title: `t-${id}`, file: 'src/config.ts',
  start_line: 11, end_line: 11, rationale: 'r', confidence: id === 'b' ? 0.9 : 0.5, kind: 'finding', scope,
});
const REVIEW = {
  verdict: 'comment', summary: 's', score: 50,
  findings: [finding('a', 'out_of_scope'), finding('b', 'out_of_scope')],
};

d('PR intent (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;
  let seq = 0;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  let intentLlm: MockLLMProvider;
  const makeApp = (opts: {
    github?: MockGitHubClient;
    intentFixture?: unknown;
    fetchUrl?: (u: string, n: number) => Promise<{ filename: string; bytes: Uint8Array }>;
  } = {}) =>
    buildApp({
      config: loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv),
      db: pg.handle.db,
      overrides: {
        git: new MockGitClient({ diff: DIFF }),
        github: opts.github ?? new MockGitHubClient(),
        ...(opts.fetchUrl ? { fetchUrl: opts.fetchUrl } : {}),
        llm: {
          openrouter: (intentLlm = new MockLLMProvider('openai', {
            structuredBySchema: { Intent: opts.intentFixture ?? INTENT },
            structured: REVIEW,
          })),
          openai: new MockLLMProvider('openai', { structured: REVIEW }),
        },
      },
    });

  async function setupPr(body: string | null, headSha = 'sha-1') {
    const name = `intent-${seq++}`;
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId, owner: 'acme', name, fullName: `acme/${name}` })
      .returning();
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId, repoId: repo!.id, number: 50, title: 'Add rate limiting', author: 'a', branch: 'f',
        base: 'main', headSha, additions: 1, deletions: 0, filesCount: 1, status: 'needs_review', body,
      })
      .returning();
    await pg.handle.db.insert(t.prFiles).values({
      prId: pr!.id, path: 'src/config.ts', additions: 1, deletions: 0,
      patch: '@@ -10,3 +10,4 @@\n   port: 3000,\n+  stripeKey: "sk_live_xxx",\n   redisUrl: x,',
    });
    return pr!;
  }
  const detect = async (app: Awaited<ReturnType<typeof makeApp>>, id: string) =>
    app.inject({ method: 'POST', url: `/pulls/${id}/intent/detect` });

  it('GET is null, detect stores the record with head_sha, GET returns it', async () => {
    const app = await makeApp();
    const pr = await setupPr('Adds a limiter.');
    expect((await app.inject({ method: 'GET', url: `/pulls/${pr.id}/intent` })).json()).toBeNull();
    const res = await detect(app, pr.id);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      pr_id: pr.id, intent: 'Add rate limiting', head_sha: 'sha-1', stale: false, confidence: 'high',
      risk_areas: [{ label: 'config secrets', kind: 'security' }],
    });
    const got = (await app.inject({ method: 'GET', url: `/pulls/${pr.id}/intent` })).json();
    expect(got.in_scope).toEqual(['rate limiter']);
    await app.close();
  });

  it('404 for a PR outside the workspace', async () => {
    const app = await makeApp();
    const res = await app.inject({ method: 'GET', url: '/pulls/00000000-0000-0000-0000-000000000000/intent' });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it('empty body → low confidence, title/files used, body skipped', async () => {
    const app = await makeApp();
    const pr = await setupPr('');
    const rec = (await detect(app, pr.id)).json();
    expect(rec.confidence).toBe('low');
    expect(rec.sources.map((s: { kind: string; status: string }) => `${s.kind}:${s.status}`)).toEqual([
      'pr_title:used', 'pr_body:skipped', 'files:used',
    ]);
    await app.close();
  });

  it('skips PRs-as-issues and flags a 404 issue unavailable; docs via github blob are read', async () => {
    const github = new MockGitHubClient({
      issues: {
        7: { number: 7, title: 'A PR', body: 'x', state: 'open', is_pull_request: true },
        8: 'error',
        9: { number: 9, title: 'Real', body: 'details', state: 'open', is_pull_request: false },
      },
      files: { 'docs/plan.md': '# plan' },
    });
    const app = await makeApp({ github });
    const pr = await setupPr('Fixes #9, see #7 and #8. https://github.com/acme/x/blob/main/docs/plan.md');
    const rec = (await detect(app, pr.id)).json();
    expect(rec.sources.find((s: { ref: string }) => s.ref.endsWith('#9'))).toMatchObject({ status: 'used' });
    expect(rec.sources.find((s: { ref: string }) => s.ref.endsWith('#7'))).toMatchObject({ status: 'skipped', reason: 'is_pull_request' });
    expect(rec.sources.find((s: { ref: string }) => s.ref.endsWith('#8'))).toMatchObject({ status: 'unavailable' });
    expect(rec.sources.find((s: { kind: string }) => s.kind === 'doc')).toMatchObject({ status: 'used' });
    expect(rec.confidence).toBe('low');
    await app.close();
  });

  it('a notion link is unavailable and never fetched', async () => {
    const fetchUrl = vi.fn();
    const app = await makeApp({ fetchUrl });
    const pr = await setupPr('Plan: https://www.notion.so/team/Plan-123?token=secret');
    const rec = (await detect(app, pr.id)).json();
    expect(rec.sources.find((s: { kind: string }) => s.kind === 'doc')).toMatchObject({
      ref: 'www.notion.so/team/Plan-123', status: 'unavailable', reason: 'auth_required',
    });
    expect(fetchUrl).not.toHaveBeenCalled();
    await app.close();
  });

  const promptOf = () =>
    (intentLlm.calls.at(-1)!.req as { messages: { content: string }[] }).messages[1]!.content;

  it('an inline plan longer than 4000 chars reaches the classifier; over 16000 is truncated → low', async () => {
    const app = await makeApp();
    const long = `PLAN-START ${'x'.repeat(9000)} PLAN-END`;
    const pr = await setupPr(long);
    const rec = (await detect(app, pr.id)).json();
    expect(promptOf()).toContain('PLAN-END');
    expect(rec.confidence).toBe('high');
    const huge = await setupPr(`${'y'.repeat(17000)}`);
    const rec2 = (await detect(app, huge.id)).json();
    expect(rec2.sources.find((x: { kind: string }) => x.kind === 'pr_body')).toMatchObject({ reason: 'truncated' });
    expect(rec2.confidence).toBe('low');
    await app.close();
  });

  it('a relative link resolves through getFileText at the PR head sha, labelled Plan/spec', async () => {
    const github = new MockGitHubClient({ files: { 'docs/plans/x.md': 'THE PLAN: only touch the limiter' } });
    const spy = vi.spyOn(github, 'getFileText');
    const app = await makeApp({ github });
    const pr = await setupPr('See [plan](docs/plans/x.md)', 'head-abc');
    const rec = (await detect(app, pr.id)).json();
    expect(spy).toHaveBeenCalledWith(expect.anything(), 'docs/plans/x.md', 'head-abc', expect.any(Number));
    expect(rec.sources.find((x: { kind: string }) => x.kind === 'doc')).toMatchObject({ ref: 'docs/plans/x.md', status: 'used' });
    expect(promptOf()).toContain('<untrusted source="Plan/spec: docs/plans/x.md">');
    await app.close();
  });

  it('a public https .md link goes through fetchUrl; a failure is fetch_failed', async () => {
    const fetchUrl = vi
      .fn()
      .mockResolvedValueOnce({ filename: 'plan.md', bytes: new TextEncoder().encode('PUBLIC PLAN') })
      .mockRejectedValueOnce(new Error('The URL returned HTTP 404'));
    const app = await makeApp({ fetchUrl });
    const ok = await setupPr('Plan https://example.com/plan.md');
    const rec = (await detect(app, ok.id)).json();
    expect(fetchUrl).toHaveBeenCalledWith('https://example.com/plan.md', expect.any(Number));
    expect(rec.sources.find((x: { kind: string }) => x.kind === 'doc')).toMatchObject({ ref: 'example.com/plan.md', status: 'used' });
    expect(promptOf()).toContain('PUBLIC PLAN');
    const bad = await setupPr('Plan https://example.com/gone.md');
    const rec2 = (await detect(app, bad.id)).json();
    expect(rec2.sources.find((x: { kind: string }) => x.kind === 'doc')).toMatchObject({
      status: 'unavailable', reason: 'fetch_failed: 404',
    });
    expect(promptOf()).toContain('Plan/spec: example.com/gone.md (fetch_failed: 404)');
    await app.close();
  });

  it('head_sha change → stale, re-detect → fresh', async () => {
    const app = await makeApp();
    const pr = await setupPr('body');
    await detect(app, pr.id);
    await pg.handle.db.update(t.pullRequests).set({ headSha: 'sha-2' }).where(eq(t.pullRequests.id, pr.id));
    expect((await app.inject({ method: 'GET', url: `/pulls/${pr.id}/intent` })).json().stale).toBe(true);
    const re = (await detect(app, pr.id)).json();
    expect(re).toMatchObject({ stale: false, head_sha: 'sha-2' });
    await app.close();
  });

  async function runAgent(app: Awaited<ReturnType<typeof makeApp>>, prId: string) {
    const agent = (
      await app.inject({
        method: 'POST', url: '/agents',
        payload: { name: `ag-${seq++}`, provider: 'openai', model: 'gpt-4.1', system_prompt: 'You review.' },
      })
    ).json();
    const body = (
      await app.inject({ method: 'POST', url: `/pulls/${prId}/review`, payload: { agentId: agent.id } })
    ).json();
    await waitForPrRuns(pg.handle.db, prId, { expected: 1 });
    const runId = body.runs[0].run_id as string;
    // agent_runs flips to done just before the trace doc is saved — poll for it.
    let trace: { prompt_assembly?: unknown } = {};
    for (let i = 0; i < 100 && !trace.prompt_assembly; i++) {
      trace = (await app.inject({ method: 'GET', url: `/runs/${runId}/trace` })).json();
      if (!trace.prompt_assembly) await new Promise((r) => setTimeout(r, 25));
    }
    return { runId, trace: trace as any };
  }

  it('the review run uses the intent: prompt section, trace field, scope filter', async () => {
    const app = await makeApp();
    const pr = await setupPr('Adds a limiter.');
    const { trace } = await runAgent(app, pr.id);
    expect(trace.prompt_assembly.intent).toContain('Intent: Add rate limiting');
    expect(trace.prompt_assembly.user).toContain('## PR intent');
    const msgs = trace.log.map((l: { msg: string }) => l.msg);
    expect(msgs.some((m: string) => m.startsWith('Intent classifier: openrouter/'))).toBe(true);
    expect(msgs.some((m: string) => m.startsWith('Scope filter: dropped 1'))).toBe(true);
    await app.close();
  });

  it('a classifier failure does not fail the run', async () => {
    const app = await makeApp({ intentFixture: { bad: true } });
    const pr = await setupPr('Adds a limiter.');
    const { runId, trace } = await runAgent(app, pr.id);
    const [run] = await pg.handle.db.select().from(t.agentRuns).where(eq(t.agentRuns.id, runId));
    expect(run!.status).toBe('done');
    expect(trace.prompt_assembly.intent).toBeUndefined();
    expect(trace.log.some((l: { msg: string }) => l.msg.startsWith('Intent unavailable'))).toBe(true);
    await app.close();
  });

  it('no GitHub token: detect still succeeds, GitHub sources are unavailable, confidence low', async () => {
    const app = await makeApp();
    vi.spyOn(app.container, 'github').mockRejectedValue(new ConfigError('GITHUB_TOKEN is not configured'));
    const pr = await setupPr('Fixes #9. See [plan](docs/plans/x.md) and https://github.com/acme/x/blob/main/docs/p.md');
    const res = await detect(app, pr.id);
    expect(res.statusCode).toBe(200);
    const rec = res.json();
    const gh = rec.sources.filter((s: { kind: string }) => s.kind === 'issue' || s.kind === 'doc');
    expect(gh).toHaveLength(3);
    for (const s of gh) expect(s).toMatchObject({ status: 'unavailable', reason: 'github_not_configured' });
    expect(rec.confidence).toBe('low');
    await app.close();
  });

  it('a classifier LLM failure on detect → 502 intent_failed', async () => {
    const app = await makeApp({ intentFixture: { bad: true } });
    const pr = await setupPr('Adds a limiter.');
    const res = await detect(app, pr.id);
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('intent_failed');
    await app.close();
  });

  it('at most INTENT_MAX_DOCS (5) doc links are fetched; an over-8000-char doc is truncated → low', async () => {
    const fetchUrl = vi.fn(async () => ({ filename: 'p.md', bytes: new TextEncoder().encode('short plan') }));
    const app = await makeApp({ fetchUrl });
    const links = Array.from({ length: 7 }, (_, i) => `https://example.com/p${i}.md`).join(' ');
    const pr = await setupPr(`Plans: ${links}`);
    const rec = (await detect(app, pr.id)).json();
    expect(rec.sources.filter((s: { kind: string }) => s.kind === 'doc')).toHaveLength(5);
    expect(fetchUrl).toHaveBeenCalledTimes(5);

    const big = vi.fn(async () => ({ filename: 'p.md', bytes: new TextEncoder().encode('z'.repeat(8001)) }));
    const app2 = await makeApp({ fetchUrl: big });
    const pr2 = await setupPr('Plan https://example.com/big.md');
    const rec2 = (await detect(app2, pr2.id)).json();
    expect(rec2.sources.find((s: { kind: string }) => s.kind === 'doc')).toMatchObject({ status: 'used', reason: 'truncated' });
    expect(rec2.confidence).toBe('low');
    await app.close();
    await app2.close();
  });

  it('a review run logs two separate records: intent_classifier (no source text) and review', async () => {
    const BODY_MARK = 'BODY-MARKER-7f3a';
    const app = await makeApp();
    const records: Record<string, unknown>[] = [];
    const cap = (obj: unknown) => { if (obj && typeof obj === 'object') records.push(obj as Record<string, unknown>); };
    // No logger seam in buildApp (logLevel 'silent' → no logger): swap req.log per request.
    app.addHook('onRequest', async (req) => {
      (req as { log: unknown }).log = { info: cap, error: cap, warn: cap, debug: cap, trace: cap, fatal: cap, child: () => (req as any).log };
    });
    const pr = await setupPr(`Adds a limiter. ${BODY_MARK}`);
    await runAgent(app, pr.id);
    const classifier = records.filter((r) => r.call === 'intent_classifier');
    const review = records.filter((r) => r.call === 'review');
    expect(classifier).toHaveLength(1);
    expect(review).toHaveLength(1);
    const c = classifier[0]!;
    expect(c).toMatchObject({ provider: 'openrouter', model: expect.any(String) });
    expect((c.components as unknown[]).length).toBeGreaterThan(0);
    expect((c.sources as { kind: string }[]).map((s) => s.kind)).toEqual(['pr_title', 'pr_body', 'files']);
    const dump = JSON.stringify(c);
    expect(dump).not.toContain(BODY_MARK);
    expect(dump).not.toContain('sk_live_xxx');
    expect(dump).not.toMatch(/(^|\n)[+-] /);
    // Both records of the pair carry the same correlation id, and the review record
    // reports section sources without content and no detail hash (detail is off).
    const rv = review[0]!;
    expect(c.correlationId).toEqual(expect.any(String));
    expect(rv.correlationId).toBe(c.correlationId);
    expect(rv.components).toEqual(expect.arrayContaining([expect.objectContaining({ name: 'system', source: 'agent_prompt', trust: 'trusted' })]));
    expect(rv).not.toHaveProperty('systemSha256');
    expect(JSON.stringify(rv)).not.toContain(BODY_MARK);
    await app.close();
  });
});
