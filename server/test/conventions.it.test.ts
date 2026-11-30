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
import type { RepoIntel } from '../src/modules/repo-intel/types.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const ROUTES = "export async function routes() {\n  throw new NotFoundError('Skill not found');\n}\n";
const SERVICE = 'export class SkillsService {\n  constructor(container: Container) {}\n}\n';

/** Conventions extractor: 2-step model dialogue (mocked), grounding, curate, save as Skill. */
d('conventions API', () => {
  let pg: PgFixture;
  let app: FastifyInstance;
  let clone: string;
  let repoId: string;
  let unindexedRepoId: string;
  let llm: MockLLMProvider;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    clone = await mkdtemp(join(tmpdir(), 'dd-conv-'));
    await mkdir(join(clone, 'src'));
    await writeFile(join(clone, 'src/routes.ts'), ROUTES);
    await writeFile(join(clone, 'src/service.ts'), SERVICE);

    const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'acme', name: 'shop', fullName: 'acme/shop', clonePath: clone })
      .returning();
    repoId = repo!.id;
    const [unindexed] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'acme', name: 'empty', fullName: 'acme/empty', clonePath: clone })
      .returning();
    unindexedRepoId = unindexed!.id;

    llm = new MockLLMProvider('openai', {
      structuredBySchema: {
        ConventionFileSelection: { paths: ['src/routes.ts', 'src/service.ts', 'not/in/pool.ts'] },
        ConventionExtraction: {
          conventions: [
            {
              rule: 'Throw NotFoundError for missing rows',
              evidence_path: 'src/routes.ts',
              evidence_snippet: "throw new NotFoundError('Skill not found');",
              confidence: 0.9,
            },
            {
              rule: 'Services take the DI container',
              evidence_path: 'src/service.ts',
              evidence_snippet: 'constructor(container: Container) {}',
              confidence: 0.7,
            },
            { rule: 'Invented', evidence_path: 'src/routes.ts', evidence_snippet: 'reply.send(500)', confidence: 0.5 },
          ],
        },
      },
    });
    const repoIntel = {
      getConventionSamples: async (id: string) =>
        id === unindexedRepoId ? [] : ['src/routes.ts', 'src/service.ts'],
    } as unknown as RepoIntel;

    const config = loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);
    app = await buildApp({
      config,
      db: pg.handle.db,
      overrides: { git: new MockGitClient(), github: new MockGitHubClient(), llm: { openai: llm }, repoIntel },
    });
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
  });

  /** Start a background scan and wait for the job queue to drain. */
  const extract = async (id = repoId) => {
    const res = await app.inject({ method: 'POST', url: `/repos/${id}/conventions/extract` });
    await app.container.jobs.onIdle();
    return res;
  };
  const scan = async (id = repoId) =>
    (await app.inject({ method: 'GET', url: `/repos/${id}/conventions` })).json();
  const list = async () => (await scan()).candidates;

  it('runs the 2-step dialogue as a background job and persists grounded candidates', async () => {
    const res = await extract();
    expect(res.statusCode).toBe(202);
    expect(res.json()).toMatchObject({
      status: 'running',
      progress: { stage: 'selecting', step: 1, total: 4 },
      error: null,
    });

    const body = await scan();
    expect(body).toMatchObject({
      status: 'idle',
      progress: null,
      error: null,
      sample_files: 2,
      scanned_at: expect.any(String),
    });
    expect(body.candidates.map((c: { rule: string }) => c.rule).sort()).toEqual([
      'Services take the DI container',
      'Throw NotFoundError for missing rows',
    ]);
    expect(body.candidates[0]).toMatchObject({ accepted: false, id: expect.any(String) });
    expect(llm.calls.map((c) => (c.req as { schemaName: string }).schemaName)).toEqual([
      'ConventionFileSelection',
      'ConventionExtraction',
    ]);
  });

  it('a failed scan reports status failed with the error, no retry', async () => {
    const before = llm.calls.length;
    expect((await extract(unindexedRepoId)).statusCode).toBe(202);
    expect(await scan(unindexedRepoId)).toMatchObject({
      status: 'failed',
      error: expect.stringContaining('no indexed files'),
      candidates: [],
    });
    expect(llm.calls.length).toBe(before);
  });

  it('accepts, edits and rejects candidates; re-scan replaces the set', async () => {
    const [a, b] = await list();
    const patched = await app.inject({
      method: 'PATCH',
      url: `/conventions/${a.id}`,
      payload: { accepted: true, rule: 'Edited rule' },
    });
    expect(patched.json()).toMatchObject({ id: a.id, accepted: true, rule: 'Edited rule' });

    expect((await app.inject({ method: 'DELETE', url: `/conventions/${b.id}` })).statusCode).toBe(200);
    expect(await list()).toHaveLength(1);
    expect((await app.inject({ method: 'DELETE', url: `/conventions/${b.id}` })).statusCode).toBe(404);
    expect(
      (await app.inject({ method: 'PATCH', url: `/conventions/${a.id}`, payload: {} })).statusCode,
    ).toBeGreaterThanOrEqual(400);

    await extract();
    const fresh = await list();
    expect(fresh).toHaveLength(2);
    expect(fresh.every((c: { accepted: boolean }) => !c.accepted)).toBe(true);
  });

  it('saves a convention skill with source extracted and evidence files', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/skills',
      payload: {
        name: 'shop-conventions',
        description: 'House rules',
        type: 'convention',
        source: 'extracted',
        body: '- Throw NotFoundError',
        evidence_files: ['src/routes.ts'],
      },
    });
    expect(res.statusCode).toBe(201);
    expect(res.json()).toMatchObject({ type: 'convention', source: 'extracted', evidence_files: ['src/routes.ts'] });
    const [row] = await pg.handle.db.select().from(t.skills).where(eq(t.skills.name, 'shop-conventions'));
    expect(row!.evidenceFiles).toEqual(['src/routes.ts']);
  });

  it('404s for an unknown repo', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/repos/00000000-0000-0000-0000-000000000000/conventions/extract',
    });
    expect(res.statusCode).toBe(404);
  });
});
