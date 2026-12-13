/** GET /pulls/:id/history — Testcontainers pg + MockGitHubClient. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { PrHistory } from '@devdigest/shared';
import { MockGitHubClient } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

d('GET /pulls/:id/history (Testcontainers pg)', () => {
  let pg: PgFixture;
  let bigPr: string;
  let noFilesPr: string;
  let foreignPr: string;

  const get = async (id: string, overrides: Record<string, unknown>) => {
    const app = await buildApp({ config: config(), db: pg.handle.db, overrides: overrides as never });
    return app.inject({ method: 'GET', url: `/pulls/${id}/history` });
  };
  const mkPr = async (workspaceId: string, repoId: string, number: number) => {
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({ workspaceId, repoId, number, title: 't', author: 'a', branch: 'b', base: 'main', headSha: 'sha', additions: 0, deletions: 0, filesCount: 0, status: 'open' })
      .returning();
    return pr!.id;
  };

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    const [repo] = await pg.handle.db.insert(t.repos).values({ workspaceId: ws!.id, owner: 'o', name: 'hist', fullName: 'o/hist' }).returning();
    bigPr = await mkPr(ws!.id, repo!.id, 10);
    noFilesPr = await mkPr(ws!.id, repo!.id, 11);
    // f0 has the smallest churn (1), f1..f20 have churn 10..
    await pg.handle.db.insert(t.prFiles).values(
      Array.from({ length: 21 }, (_, i) => ({ prId: bigPr, path: `src/f${i}.ts`, additions: i === 0 ? 1 : 10 + i, deletions: 0 })),
    );
    const [ws2] = await pg.handle.db.insert(t.workspaces).values({ name: 'other' }).returning();
    const [repo2] = await pg.handle.db.insert(t.repos).values({ workspaceId: ws2!.id, owner: 'x', name: 'y', fullName: 'x/y' }).returning();
    foreignPr = await mkPr(ws2!.id, repo2!.id, 1);
  });
  afterAll(async () => {
    await pg?.stop();
  });

  it('(a) top-20 paths by churn, merged others only, valid PrHistory', async () => {
    const m = (n: number, mergedAt: string | null) => ({ number: n, title: `PR ${n}`, mergedAt, author: 'bob' });
    const gh = new MockGitHubClient({
      pathPulls: {
        'src/f1.ts': [m(10, '2026-01-01T00:00:00Z'), m(7, '2026-02-01T00:00:00Z'), m(8, null)],
        'src/f2.ts': [m(7, '2026-02-01T00:00:00Z')],
      },
    });
    const res = await get(bigPr, { github: gh });
    expect(res.statusCode).toBe(200);
    expect(gh.pathPullCalls).toHaveLength(1);
    const call = gh.pathPullCalls[0]!;
    expect(call).toMatchObject({ repo: { owner: 'o', name: 'hist' }, ref: 'main', commitsPerPath: 10 });
    expect(call.paths).toHaveLength(20);
    expect(call.paths).not.toContain('src/f0.ts');
    const body = PrHistory.parse(res.json());
    expect(body.history).toHaveLength(1);
    expect(body.history[0]).toMatchObject({ pr_number: 7, files_overlap: ['src/f1.ts', 'src/f2.ts'] });
  });

  it('(b) no GitHub token → 503 github_not_configured', async () => {
    const res = await get(bigPr, { secrets: { get: async () => undefined } });
    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('github_not_configured');
  });

  it('(c) GitHub failure → 502 external_service_error without the raw message', async () => {
    const res = await get(bigPr, { github: new MockGitHubClient({ pathPulls: 'error' }) });
    expect(res.statusCode).toBe(502);
    expect(res.json().error.code).toBe('external_service_error');
    expect(res.payload).not.toContain('GitHub unavailable');
  });

  it('(d) PR without pr_files → empty history, GitHub not called, no token needed', async () => {
    const gh = new MockGitHubClient();
    const res = await get(noFilesPr, { github: gh });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ history: [] });
    expect(gh.pathPullCalls).toHaveLength(0);
    const noToken = await get(noFilesPr, { secrets: { get: async () => undefined } });
    expect(noToken.statusCode).toBe(200);
  });

  it('(e) unknown uuid → 404', async () => {
    expect((await get(randomUUID(), { github: new MockGitHubClient() })).statusCode).toBe(404);
  });

  it('(f) PR of another workspace → 404, GitHub not called', async () => {
    const gh = new MockGitHubClient();
    expect((await get(foreignPr, { github: gh })).statusCode).toBe(404);
    expect(gh.pathPullCalls).toHaveLength(0);
  });
});
