import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { buildApp } from '../src/app.js';
import { loadConfig } from '../src/platform/config.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { MockGitClient, MockGitHubClient } from '../src/adapters/mocks.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

/** S12 — skill stats from agent_run_skills ⋈ agent_runs ⋈ reviews ⋈ findings, 30-day window. */
d('GET /skills/:id/stats', () => {
  let pg: PgFixture;
  let app: FastifyInstance;
  let skillId: string;
  let idleSkillId: string;
  let agentId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const config = loadConfig({ ...process.env, NODE_ENV: 'test' } as NodeJS.ProcessEnv);
    app = await buildApp({
      config,
      db: pg.handle.db,
      overrides: { git: new MockGitClient(), github: new MockGitHubClient() },
    });

    const mkSkill = async (name: string) =>
      (
        await app.inject({
          method: 'POST',
          url: '/skills',
          payload: { name, description: 'd', type: 'rubric', body: 'b' },
        })
      ).json().id as string;
    skillId = await mkSkill('stats-skill');
    idleSkillId = await mkSkill('idle-skill');
    agentId = (
      await app.inject({
        method: 'POST',
        url: '/agents',
        payload: { name: 'Stats agent', provider: 'openai', model: 'gpt-4o-mini', system_prompt: 'x' },
      })
    ).json().id as string;
    await app.inject({ method: 'POST', url: `/agents/${agentId}/skills`, payload: { skill_ids: [skillId, idleSkillId] } });

    const { db } = pg.handle;
    const [{ workspaceId }] = await db.select({ workspaceId: t.agents.workspaceId }).from(t.agents).limit(1) as [{ workspaceId: string }];
    const [repo] = await db
      .insert(t.repos)
      .values({ workspaceId, owner: 'o', name: 'r', fullName: 'o/r' })
      .returning();
    const [pr] = await db
      .insert(t.pullRequests)
      .values({ workspaceId, repoId: repo!.id, number: 1, title: 't', author: 'a', branch: 'b', base: 'main', headSha: 'sha' })
      .returning();

    const old = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    const [withSkill, withoutSkill, oldRun] = await db
      .insert(t.agentRuns)
      .values([
        { workspaceId, agentId, prId: pr!.id, status: 'done' },
        { workspaceId, agentId, prId: pr!.id, status: 'done' },
        { workspaceId, agentId, prId: pr!.id, status: 'done', ranAt: old },
      ])
      .returning();
    // Run 2 had the skill disabled → no agent_run_skills row.
    await db.insert(t.agentRunSkills).values([
      { runId: withSkill!.id, skillId, skillVersion: 1, order: 0 },
      { runId: oldRun!.id, skillId, skillVersion: 1, order: 0 },
    ]);

    const finding = (category: string, extra: Record<string, unknown> = {}) => ({
      file: 'a.ts', startLine: 1, endLine: 1, severity: 'WARNING', category, title: 't',
      rationale: 'r', confidence: 0.9, ...extra,
    });
    const [review, oldReview, otherReview] = await db
      .insert(t.reviews)
      .values([
        { workspaceId, prId: pr!.id, agentId, runId: withSkill!.id, kind: 'review' },
        { workspaceId, prId: pr!.id, agentId, runId: oldRun!.id, kind: 'review' },
        { workspaceId, prId: pr!.id, agentId, runId: withoutSkill!.id, kind: 'review' },
      ])
      .returning();
    await db.insert(t.findings).values([
      { reviewId: review!.id, ...finding('testing', { acceptedAt: new Date() }) },
      { reviewId: review!.id, ...finding('testing', { dismissedAt: new Date() }) },
      { reviewId: review!.id, ...finding('correctness') },
      { reviewId: oldReview!.id, ...finding('security', { acceptedAt: new Date() }) },
      { reviewId: otherReview!.id, ...finding('style', { dismissedAt: new Date() }) },
    ]);
  });
  afterAll(async () => {
    await app?.close();
    await pg?.stop();
  });

  it('counts runs, pull rate, findings, accept rate and categories in the window', async () => {
    const res = await app.inject({ method: 'GET', url: `/skills/${skillId}/stats` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      used_by: [{ id: agentId, name: 'Stats agent' }],
      runs_30d: 1,
      pull_rate: 0.5,
      findings_30d: 3,
      accept_rate: 0.5,
      by_category: [
        { category: 'testing', count: 2 },
        { category: 'correctness', count: 1 },
      ],
    });
  });

  it('a linked skill with no runs → zeros/nulls (pull rate 0 of 2 runs)', async () => {
    const res = await app.inject({ method: 'GET', url: `/skills/${idleSkillId}/stats` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      runs_30d: 0,
      pull_rate: 0,
      findings_30d: 0,
      accept_rate: null,
      by_category: [],
    });
  });

  it('an unlinked skill with no runs → nulls', async () => {
    const id = (
      await app.inject({ method: 'POST', url: '/skills', payload: { name: 'lonely', description: 'd', type: 'custom', body: 'b' } })
    ).json().id;
    expect((await app.inject({ method: 'GET', url: `/skills/${id}/stats` })).json()).toEqual({
      used_by: [],
      runs_30d: 0,
      pull_rate: null,
      findings_30d: 0,
      accept_rate: null,
      by_category: [],
    });
  });

  it('GET /skills carries the same pull/accept rates per skill', async () => {
    const list = (await app.inject({ method: 'GET', url: '/skills' })).json();
    const row = list.find((s: { id: string }) => s.id === skillId);
    expect(row).toMatchObject({ pull_rate: 0.5, accept_rate: 0.5 });
    const idle = list.find((s: { id: string }) => s.id === idleSkillId);
    expect(idle).toMatchObject({ pull_rate: 0, accept_rate: null });
  });

  it('pull rate stays ≤ 1 after the agent is unlinked (its runs with the skill still count)', async () => {
    await app.inject({ method: 'POST', url: `/agents/${agentId}/skills`, payload: { skill_ids: [idleSkillId] } });
    const stats = (await app.inject({ method: 'GET', url: `/skills/${skillId}/stats` })).json();
    expect(stats).toMatchObject({ used_by: [], runs_30d: 1, pull_rate: 1 });
  });
});
