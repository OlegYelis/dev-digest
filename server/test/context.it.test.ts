import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { PROJECT_CONTEXT_LIMITS } from '@devdigest/shared';
import { MockGitClient, MockGitHubClient } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const A = 'Alpha spec\n';
const FILES: Record<string, string> = {
  'specs/a.md': A,
  'server/docs/b.md': 'Beta doc\n',
  '.devdigest/specs/c.md': 'Gamma\n',
  'insights/d.md': 'Delta\n',
  'docs/e.md': '',
  'src/e.md': 'not a context doc\n',
  'README.md': 'root readme\n',
};
const FOUR = (n: number) => 'x'.repeat(n);

/** Project Context API: discovery, read/edit/discard, attachments to agents and skills. */
d('Project Context API', () => {
  let pg: PgFixture;
  let app: FastifyInstance;
  let clone: string;
  let outside: string;
  let repoId: string;
  let noCheckoutRepoId: string;

  const get = (url: string) => app.inject({ method: 'GET', url });
  const put = (url: string, payload: unknown) => app.inject({ method: 'PUT', url, payload });
  const docUrl = (p: string) => `/repos/${repoId}/context/doc?path=${encodeURIComponent(p)}`;
  const save = (path: string, content: string) => put(`/repos/${repoId}/context/doc`, { path, content });

  const mkAgent = async (name: string) =>
    (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name, provider: 'openai', model: 'gpt-4o-mini', system_prompt: 'Review the diff.' },
      })
    ).json();
  const mkSkill = async (name: string) =>
    (
      await app.inject({
        method: 'POST',
        url: '/skills',
        payload: { name, description: 'Desc', type: 'rubric', body: 'Body v1' },
      })
    ).json();

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    clone = await mkdtemp(join(tmpdir(), 'dd-ctx-'));
    outside = await mkdtemp(join(tmpdir(), 'dd-ctx-out-'));
    for (const [rel, text] of Object.entries(FILES)) {
      await mkdir(join(clone, rel, '..'), { recursive: true });
      await writeFile(join(clone, rel), text);
    }
    await writeFile(join(outside, 'secret.md'), 'secret\n');
    await symlink(join(outside, 'secret.md'), join(clone, 'specs/link.md'));

    const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
    const mk = async (name: string, clonePath: string | null) =>
      (
        await pg.handle.db
          .insert(t.repos)
          .values({ workspaceId: ws!.id, owner: 'acme', name, fullName: `acme/${name}`, clonePath })
          .returning()
      )[0]!.id;
    repoId = await mk('ctx', clone);
    noCheckoutRepoId = await mk('nock', null);

    const config = loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);
    app = await buildApp({
      config,
      db: pg.handle.db,
      overrides: { git: new MockGitClient(), github: new MockGitHubClient() },
    });
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
    if (clone) await rm(clone, { recursive: true, force: true });
    if (outside) await rm(outside, { recursive: true, force: true });
  });

  it('R57/FM2: more matching docs than the cap → first maxDocs by path, rest dropped', async () => {
    const big = await mkdtemp(join(tmpdir(), 'dd-ctx-cap-'));
    try {
      await mkdir(join(big, 'docs'));
      const n = PROJECT_CONTEXT_LIMITS.maxDocs + 1;
      await Promise.all(
        Array.from({ length: n }, (_, i) => writeFile(join(big, 'docs', `f${String(i).padStart(4, '0')}.md`), 'x')),
      );
      const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
      const [r] = await pg.handle.db
        .insert(t.repos)
        .values({ workspaceId: ws!.id, owner: 'acme', name: 'cap', fullName: 'acme/cap', clonePath: big })
        .returning();
      const res = await get(`/repos/${r!.id}/context`);
      expect(res.statusCode).toBe(200);
      const paths = res.json().map((x: { path: string }) => x.path);
      expect(paths).toHaveLength(PROJECT_CONTEXT_LIMITS.maxDocs);
      expect(paths[0]).toBe('docs/f0000.md');
      expect(paths.at(-1)).toBe(`docs/f${String(n - 2).padStart(4, '0')}.md`);
      expect(paths).not.toContain(`docs/f${String(n - 1).padStart(4, '0')}.md`);
    } finally {
      await rm(big, { recursive: true, force: true });
    }
  }, 30_000);

  it('R1/FM5: lists exactly the glob-matching docs (dot dir included, symlink escape excluded), sorted', async () => {
    const res = await get(`/repos/${repoId}/context`);
    expect(res.statusCode).toBe(200);
    const rows = res.json();
    expect(rows.map((r: { path: string }) => r.path)).toEqual([
      '.devdigest/specs/c.md',
      'docs/e.md',
      'insights/d.md',
      'server/docs/b.md',
      'specs/a.md',
    ]);
    expect(rows.find((r: { path: string }) => r.path === 'docs/e.md')).toMatchObject({ size: 0, tokens: 0 });
    expect(rows.find((r: { path: string }) => r.path === 'specs/a.md')).toMatchObject({
      type: 'specs',
      tokens: Math.ceil(A.length / 4),
      edited: false,
      used_by: 0,
    });
    expect(rows[0]).not.toHaveProperty('content');
  });

  it('R5: reads one doc with its full text', async () => {
    const res = await get(docUrl('specs/a.md'));
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ path: 'specs/a.md', content: A, edited: false });
  });

  it('R6/FM12: invalid or non-glob path -> 400; unlisted-but-valid missing file -> 404', async () => {
    for (const p of ['../../etc/passwd.md', '/etc/x.md', 'src/e.md']) {
      const res = await get(docUrl(p));
      expect(res.statusCode).toBe(400);
      expect(res.json().error.code).toBe('invalid_context_path');
    }
    expect((await get(docUrl('specs/missing.md'))).statusCode).toBe(404);
  });

  it('R7: repo without checkout -> 409 checkout_unavailable', async () => {
    const res = await get(`/repos/${noCheckoutRepoId}/context`);
    expect(res.statusCode).toBe(409);
    expect(res.json().error.code).toBe('checkout_unavailable');
  });

  it('R8: reindex returns the document count and sees a new file', async () => {
    const before = (await app.inject({ method: 'POST', url: `/repos/${repoId}/context/reindex` })).json();
    expect(before).toMatchObject({ status: 'done', pct: 100, documents: 5 });
    await writeFile(join(clone, 'specs/new.md'), 'new\n');
    const after = (await app.inject({ method: 'POST', url: `/repos/${repoId}/context/reindex` })).json();
    expect(after.documents).toBe(6);
    expect((await get(`/repos/${repoId}/context`)).json()).toHaveLength(6);
    await rm(join(clone, 'specs/new.md'));
  });

  it('R45/R43/R46/R49: edit stores DevDigest-side, tokens follow, identical text clears, upstream change flagged', async () => {
    const edited = A + FOUR(400);
    const saved = await save('specs/a.md', edited);
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ edited: true, content: edited, committed_content: A, base_changed: false });
    expect(await readFile(join(clone, 'specs/a.md'), 'utf8')).toBe(A);

    const row = (await get(`/repos/${repoId}/context`)).json().find((r: { path: string }) => r.path === 'specs/a.md');
    expect(row).toMatchObject({ edited: true, tokens: Math.ceil(A.length / 4) + 100 });

    // upstream change: edit is kept, base_changed flips
    await writeFile(join(clone, 'specs/a.md'), 'Alpha changed upstream\n');
    expect((await get(docUrl('specs/a.md'))).json()).toMatchObject({ edited: true, content: edited, base_changed: true });

    // saving the (new) committed text removes the edit
    const same = await save('specs/a.md', 'Alpha changed upstream\n');
    expect(same.json()).toMatchObject({ edited: false, committed_content: null });
    expect((await get(docUrl('specs/a.md'))).json().edited).toBe(false);
    await writeFile(join(clone, 'specs/a.md'), A);
  });

  it('R50: unlisted path or >200k chars -> 400 and the previous edit is kept', async () => {
    expect((await save('specs/a.md', 'kept edit')).statusCode).toBe(200);
    expect((await save('src/e.md', 'x')).statusCode).toBe(400);
    const big = await save('specs/a.md', FOUR(250_000));
    expect(big.statusCode).toBe(400);
    expect((await get(docUrl('specs/a.md'))).json()).toMatchObject({ edited: true, content: 'kept edit' });
  });

  it('discard removes the edit and returns the committed text', async () => {
    const res = await app.inject({ method: 'DELETE', url: docUrl('specs/a.md') });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ edited: false, content: A });
  });

  it('FM12: an edit for a since-deleted file -> GET doc 404', async () => {
    await writeFile(join(clone, 'specs/gone.md'), 'temp\n');
    expect((await save('specs/gone.md', 'edited temp')).statusCode).toBe(200);
    await rm(join(clone, 'specs/gone.md'));
    expect((await get(docUrl('specs/gone.md'))).statusCode).toBe(404);
  });

  it('R19/Q-10: agent attach validates, keeps previous on 400, and never bumps the agent version', async () => {
    const agent = await mkAgent('Ctx Agent');
    const url = `/agents/${agent.id}/context`;
    expect((await get(url)).json()).toEqual({ paths: [] });

    const ok = await put(url, { paths: ['specs/a.md', 'server/docs/b.md', 'specs/a.md'] });
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ paths: ['specs/a.md', 'server/docs/b.md'] });

    for (const paths of [['../x.md'], ['/abs.md'], ['src/e.md'], Array.from({ length: 51 }, (_, i) => `docs/${i}.md`)]) {
      const bad = await put(url, { paths });
      expect(bad.statusCode).toBe(400);
      expect(bad.json().error.code).toBe('invalid_context_paths');
    }
    expect((await get(url)).json()).toEqual({ paths: ['specs/a.md', 'server/docs/b.md'] });

    expect((await get(`/agents/${agent.id}`)).json().version).toBe(agent.version);
    expect((await get(`/agents/${agent.id}/versions`)).json()).toHaveLength(1);
  });

  it('R19/R42: skill attach validates and does not create a skill version or change the body', async () => {
    const skill = await mkSkill('ctx-skill-a');
    const url = `/skills/${skill.id}/context`;
    expect((await put(url, { paths: ['specs/a.md'] })).json()).toEqual({ paths: ['specs/a.md'] });
    expect((await put(url, { paths: ['src/e.md'] })).statusCode).toBe(400);
    expect((await get(url)).json()).toEqual({ paths: ['specs/a.md'] });

    const after = (await get(`/skills/${skill.id}`)).json();
    expect(after.version).toBe(skill.version);
    expect(after.body).toBe('Body v1');
    expect((await get(`/skills/${skill.id}/versions`)).json()).toHaveLength(1);
  });

  it('FM15: unknown agent / skill / repo -> 404', async () => {
    const id = '00000000-0000-4000-8000-000000000000';
    for (const url of [`/agents/${id}/context`, `/skills/${id}/context`]) {
      expect((await get(url)).statusCode).toBe(404);
      expect((await put(url, { paths: [] })).statusCode).toBe(404);
    }
    expect((await get(`/repos/${id}/context`)).statusCode).toBe(404);
  });

  it('R11: used_by counts the agent plus linked+checked skills (2), not unchecked links', async () => {
    const a = await mkAgent('Used A');
    const b = await mkAgent('Used B');
    const s = await mkSkill('ctx-skill-used');
    const doc = 'insights/d.md';
    await put(`/agents/${a.id}/context`, { paths: [doc] });
    await put(`/skills/${s.id}/context`, { paths: [doc] });
    const link = (agentId: string, enabled: boolean) =>
      app.inject({
        method: 'POST',
        url: `/agents/${agentId}/skills`,
        payload: { items: [{ skill_id: s.id, enabled }] },
      });
    await link(a.id, true);
    await link(b.id, true);
    const used = async () =>
      (await get(`/repos/${repoId}/context`)).json().find((r: { path: string }) => r.path === doc).used_by;
    // owners: agent A (attached) + the skill (linked+checked) = 2; unchecking drops the skill
    expect(await used()).toBe(2);
    await link(a.id, false);
    await link(b.id, false);
    expect(await used()).toBe(1);
  });
});
