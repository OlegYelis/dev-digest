/** GET /pulls/:id/blast — Testcontainers pg + a fake repoIntel. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { randomUUID } from 'node:crypto';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { BlastRadius } from '@devdigest/shared';
import type { BlastResult } from '../src/modules/blast/helpers.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

d('GET /pulls/:id/blast (Testcontainers pg)', () => {
  let pg: PgFixture;
  let repoId: string;
  let prWithFiles: string;
  let prNoFiles: string;
  let foreignPr: string;
  let calls: Array<[string, string[]]>;
  let result: BlastResult;

  let indexSha = 'abc1234';
  const full: BlastResult = {
    changedSymbols: [{ file: 'src/a.ts', name: 'helper', kind: 'function' }],
    callers: [{ file: 'src/h.ts', symbol: 'handler', viaSymbol: 'helper', line: 7, rank: 1 }],
    impactedEndpoints: ['GET /x'],
    factsByFile: { 'src/h.ts': { endpoints: ['GET /x'], crons: [] } },
  };

  const get = async (id: string) => {
    const app = await buildApp({
      config: config(),
      db: pg.handle.db,
      overrides: {
        repoIntel: {
          getIndexState: async () => ({ lastIndexedSha: indexSha }),
          getBlastRadius: async (r: string, p: string[]) => {
            calls.push([r, p]);
            return result;
          },
        } as never,
      },
    });
    return app.inject({ method: 'GET', url: `/pulls/${id}/blast` });
  };

  const mkPr = async (workspaceId: string, repo: string, number: number) => {
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({ workspaceId, repoId: repo, number, title: 't', author: 'a', branch: 'b', base: 'main', headSha: 'sha', additions: 0, deletions: 0, filesCount: 0, status: 'open' })
      .returning();
    return pr!.id;
  };

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'o', name: 'blast', fullName: 'o/blast' })
      .returning();
    repoId = repo!.id;
    prWithFiles = await mkPr(ws!.id, repoId, 1);
    prNoFiles = await mkPr(ws!.id, repoId, 2);
    await pg.handle.db.insert(t.prFiles).values([
      { prId: prWithFiles, path: 'src/a.ts' },
      { prId: prWithFiles, path: 'src/b.ts' },
    ]);
    const [ws2] = await pg.handle.db.insert(t.workspaces).values({ name: 'other' }).returning();
    const [repo2] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws2!.id, owner: 'x', name: 'y', fullName: 'x/y' })
      .returning();
    foreignPr = await mkPr(ws2!.id, repo2!.id, 1);
  });
  afterAll(async () => {
    await pg?.stop();
  });

  it('maps the facade result, passes (repoId, paths), and validates against the contract', async () => {
    calls = [];
    result = full;
    const res = await get(prWithFiles);
    expect(res.statusCode).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0]![0]).toBe(repoId);
    expect([...calls[0]![1]].sort()).toEqual(['src/a.ts', 'src/b.ts']);
    const body = BlastRadius.parse(res.json());
    expect(body.downstream[0]).toMatchObject({
      symbol: 'helper',
      endpoints_affected: ['GET /x'],
      callers: [{ name: 'handler', file: 'src/h.ts', line: 7, endpoints: ['GET /x'] }],
    });
    expect(body.stats).toEqual({ symbols: 1, callers: 1, endpoints: 1, crons: 0 });
    expect(body.downstream[0]!.callers[0]!.crons).toEqual([]);
    expect(body.index_sha).toBe('abc1234');
  });

  it('empty lastIndexedSha → no index_sha', async () => {
    result = full;
    indexSha = '';
    try {
      expect('index_sha' in (await get(prWithFiles)).json()).toBe(false);
    } finally {
      indexSha = 'abc1234';
    }
  });

  it('degraded result → degraded:true + reason', async () => {
    calls = [];
    result = { changedSymbols: [], callers: [], impactedEndpoints: [], degraded: true, reason: 'index_partial' };
    const body = (await get(prWithFiles)).json();
    expect(body.degraded).toBe(true);
    expect(body.reason).toBe('index_partial');
    expect('index_sha' in body).toBe(false);
  });

  it('PR without pr_files → facade receives []', async () => {
    calls = [];
    result = { changedSymbols: [], callers: [], impactedEndpoints: [], degraded: true, reason: 'no_data' };
    const res = await get(prNoFiles);
    expect(res.statusCode).toBe(200);
    expect(calls[0]![1]).toEqual([]);
  });

  it('404 for an unknown uuid', async () => {
    expect((await get(randomUUID())).statusCode).toBe(404);
  });

  it('404 for a PR in another workspace', async () => {
    calls = [];
    expect((await get(foreignPr)).statusCode).toBe(404);
    expect(calls).toHaveLength(0);
  });
});
