/**
 * GET /pulls/lookup — read-only owner/name + number → ids. Gated on Docker
 * (needs Postgres), like the other integration tests.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import { MockGitHubClient } from '../src/adapters/mocks.js';
import * as t from '../src/db/schema.js';
import type { PullLookup } from '@devdigest/shared';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;
const config = () => loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);

d('GET /pulls/lookup (Testcontainers pg)', () => {
  let pg: PgFixture;
  let repoId: string;
  let prId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces);
    const [repo] = await pg.handle.db
      .insert(t.repos)
      .values({ workspaceId: ws!.id, owner: 'Acme', name: 'Lookup-Repo', fullName: 'Acme/Lookup-Repo' })
      .returning();
    repoId = repo!.id;
    const [pr] = await pg.handle.db
      .insert(t.pullRequests)
      .values({
        workspaceId: ws!.id,
        repoId,
        number: 42,
        title: 'Lookup me',
        author: 'a',
        branch: 'feat/x',
        base: 'main',
        headSha: 'cafebabe',
        additions: 1,
        deletions: 0,
        filesCount: 1,
        status: 'open',
      })
      .returning();
    prId = pr!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  const get = async (query: string, gh = new MockGitHubClient()) => {
    const app = await buildApp({ config: config(), db: pg.handle.db, overrides: { github: gh } });
    return app.inject({ method: 'GET', url: `/pulls/lookup?${query}` });
  };

  it('finds an imported PR', async () => {
    const res = await get('repo=Acme/Lookup-Repo&number=42');
    expect(res.statusCode).toBe(200);
    expect(res.json() as PullLookup).toEqual({
      repo_id: repoId,
      pr_id: prId,
      number: 42,
      title: 'Lookup me',
      head_sha: 'cafebabe',
    });
  });

  it('matches the repo name case-insensitively', async () => {
    const res = await get('repo=acme/LOOKUP-repo&number=42');
    expect(res.statusCode).toBe(200);
    expect((res.json() as PullLookup).pr_id).toBe(prId);
  });

  it('404 repo_not_found for an unknown repo', async () => {
    const res = await get('repo=acme/unknown&number=42');
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('repo_not_found');
  });

  it('404 pull_not_found for an unsynced PR', async () => {
    const res = await get('repo=acme/lookup-repo&number=99');
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('pull_not_found');
  });

  it('does not auto-import a PR that GitHub would list', async () => {
    const gh = new MockGitHubClient();
    const listed = await gh.listPullRequests({ owner: 'acme', name: 'lookup-repo' });
    const res = await get(`repo=acme/lookup-repo&number=${listed[0]!.number}`, gh);
    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('pull_not_found');
    const rows = await pg.handle.db.select().from(t.pullRequests);
    expect(rows.some((r) => r.repoId === repoId && r.number === listed[0]!.number)).toBe(false);
  });
});
