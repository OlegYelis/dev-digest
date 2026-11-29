import { and, asc, count, desc, eq, gte, isNull, type SQL } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';
import type { SkillSource, SkillType } from '@devdigest/shared';
import { INITIAL_SKILL_VERSION } from './constants.js';

/**
 * Skills data-access: `skills`, `skill_versions`, plus read-only stats over
 * `agent_skills`, `agent_run_skills`, `agent_runs`, `reviews`, `findings`.
 * Workspace-scoped throughout.
 */

export type SkillRow = typeof t.skills.$inferSelect;
export type SkillVersionRow = typeof t.skillVersions.$inferSelect;
export interface LinkedAgent {
  id: string;
  name: string;
}

export interface InsertSkill {
  workspaceId: string;
  name: string;
  description: string;
  type: SkillType;
  source: SkillSource;
  body: string;
  enabled?: boolean;
  evidenceFiles?: string[];
}

export interface UpdateSkill {
  name?: string;
  description?: string;
  type?: SkillType;
  body?: string;
  enabled?: boolean;
}

/** Per-skill raw counters over the stats window. */
export interface SkillCounters {
  runs: number;
  agentRuns: number;
  findings: number;
  accepted: number;
  dismissed: number;
}

export class SkillsRepository {
  constructor(private db: Db) {}

  async list(workspaceId: string): Promise<SkillRow[]> {
    return this.db
      .select()
      .from(t.skills)
      .where(eq(t.skills.workspaceId, workspaceId))
      .orderBy(asc(t.skills.name));
  }

  async get(workspaceId: string, id: string): Promise<SkillRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)));
    return row;
  }

  async getByName(workspaceId: string, name: string): Promise<SkillRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.name, name)));
    return row;
  }

  /** Insert a skill and its v1 snapshot in one transaction. */
  async insert(values: InsertSkill, message: string): Promise<SkillRow> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(t.skills)
        .values({ ...values, enabled: values.enabled ?? true, version: INITIAL_SKILL_VERSION })
        .returning();
      await tx
        .insert(t.skillVersions)
        .values({ skillId: row!.id, version: INITIAL_SKILL_VERSION, body: row!.body, message });
      return row!;
    });
  }

  /**
   * Update a skill. When `newVersion` is given, bumps `version` and inserts the
   * snapshot in the same transaction.
   */
  async update(
    workspaceId: string,
    id: string,
    patch: UpdateSkill,
    newVersion?: { version: number; message: string },
  ): Promise<SkillRow | undefined> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.skills)
        .set({ ...patch, ...(newVersion ? { version: newVersion.version } : {}) })
        .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)))
        .returning();
      if (row && newVersion) {
        await tx.insert(t.skillVersions).values({
          skillId: id,
          version: newVersion.version,
          body: row.body,
          message: newVersion.message,
        });
      }
      return row;
    });
  }

  /** Links, versions and run records cascade via FKs. */
  async delete(workspaceId: string, id: string): Promise<boolean> {
    const rows = await this.db
      .delete(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)))
      .returning({ id: t.skills.id });
    return rows.length > 0;
  }

  async listVersions(skillId: string): Promise<SkillVersionRow[]> {
    return this.db
      .select()
      .from(t.skillVersions)
      .where(eq(t.skillVersions.skillId, skillId))
      .orderBy(desc(t.skillVersions.version));
  }

  async getVersion(skillId: string, version: number): Promise<SkillVersionRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.skillVersions)
      .where(and(eq(t.skillVersions.skillId, skillId), eq(t.skillVersions.version, version)));
    return row;
  }

  /** S2 — agents with this skill checked, sorted by name, in one joined query. */
  async linkedAgents(workspaceId: string, skillId?: string): Promise<Map<string, LinkedAgent[]>> {
    const rows = await this.db
      .select({ skillId: t.agentSkills.skillId, id: t.agents.id, name: t.agents.name })
      .from(t.agentSkills)
      .innerJoin(t.agents, eq(t.agents.id, t.agentSkills.agentId))
      .where(
        and(
          eq(t.agents.workspaceId, workspaceId),
          eq(t.agentSkills.enabled, true),
          this.skillFilter(t.agentSkills.skillId, skillId),
        ),
      )
      .orderBy(asc(t.agents.name));
    const out = new Map<string, LinkedAgent[]>();
    for (const r of rows) {
      const list = out.get(r.skillId) ?? [];
      list.push({ id: r.id, name: r.name });
      out.set(r.skillId, list);
    }
    return out;
  }

  /** S12 — counters grouped by skill_id (3 grouped queries, no N+1). */
  async rates(workspaceId: string, since: Date, skillId?: string): Promise<Map<string, SkillCounters>> {
    const inWindow = and(
      eq(t.agentRuns.workspaceId, workspaceId),
      gte(t.agentRuns.ranAt, since),
    );
    const [runs, agentRuns, orphanRuns, findings] = await Promise.all([
      // Runs where the skill was injected.
      this.db
        .select({ skillId: t.agentRunSkills.skillId, n: count() })
        .from(t.agentRunSkills)
        .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.agentRunSkills.runId))
        .where(and(inWindow, this.skillFilter(t.agentRunSkills.skillId, skillId)))
        .groupBy(t.agentRunSkills.skillId),
      // All runs by the agents that currently have the skill checked.
      this.db
        .select({ skillId: t.agentSkills.skillId, n: count() })
        .from(t.agentSkills)
        .innerJoin(t.agentRuns, eq(t.agentRuns.agentId, t.agentSkills.agentId))
        .where(and(inWindow, eq(t.agentSkills.enabled, true), this.skillFilter(t.agentSkills.skillId, skillId)))
        .groupBy(t.agentSkills.skillId),
      // Runs with the skill by agents that NO LONGER have it checked — added to
      // the denominator so pull_rate never exceeds 1 after an unlink/uncheck.
      this.db
        .select({ skillId: t.agentRunSkills.skillId, n: count() })
        .from(t.agentRunSkills)
        .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.agentRunSkills.runId))
        .leftJoin(
          t.agentSkills,
          and(
            eq(t.agentSkills.agentId, t.agentRuns.agentId),
            eq(t.agentSkills.skillId, t.agentRunSkills.skillId),
            eq(t.agentSkills.enabled, true),
          ),
        )
        .where(
          and(inWindow, isNull(t.agentSkills.agentId), this.skillFilter(t.agentRunSkills.skillId, skillId)),
        )
        .groupBy(t.agentRunSkills.skillId),
      // Findings produced in runs with the skill (co-occurrence).
      this.db
        .select({
          skillId: t.agentRunSkills.skillId,
          n: count(),
          accepted: count(t.findings.acceptedAt),
          dismissed: count(t.findings.dismissedAt),
        })
        .from(t.agentRunSkills)
        .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.agentRunSkills.runId))
        .innerJoin(t.reviews, eq(t.reviews.runId, t.agentRunSkills.runId))
        .innerJoin(t.findings, eq(t.findings.reviewId, t.reviews.id))
        .where(and(inWindow, this.skillFilter(t.agentRunSkills.skillId, skillId)))
        .groupBy(t.agentRunSkills.skillId),
    ]);
    const out = new Map<string, SkillCounters>();
    const at = (id: string) => {
      let c = out.get(id);
      if (!c) out.set(id, (c = { runs: 0, agentRuns: 0, findings: 0, accepted: 0, dismissed: 0 }));
      return c;
    };
    for (const r of runs) at(r.skillId).runs = r.n;
    for (const r of agentRuns) at(r.skillId).agentRuns = r.n;
    for (const r of orphanRuns) at(r.skillId).agentRuns += r.n;
    for (const r of findings) {
      Object.assign(at(r.skillId), { findings: r.n, accepted: r.accepted, dismissed: r.dismissed });
    }
    return out;
  }

  /** S12 — findings by category from runs with this skill, most frequent first. */
  async findingsByCategory(
    workspaceId: string,
    skillId: string,
    since: Date,
  ): Promise<{ category: string; count: number }[]> {
    const n = count();
    return this.db
      .select({ category: t.findings.category, count: n })
      .from(t.agentRunSkills)
      .innerJoin(t.agentRuns, eq(t.agentRuns.id, t.agentRunSkills.runId))
      .innerJoin(t.reviews, eq(t.reviews.runId, t.agentRunSkills.runId))
      .innerJoin(t.findings, eq(t.findings.reviewId, t.reviews.id))
      .where(
        and(
          eq(t.agentRuns.workspaceId, workspaceId),
          gte(t.agentRuns.ranAt, since),
          eq(t.agentRunSkills.skillId, skillId),
        ),
      )
      .groupBy(t.findings.category)
      .orderBy(desc(n), asc(t.findings.category));
  }

  private skillFilter(col: typeof t.agentSkills.skillId | typeof t.agentRunSkills.skillId, skillId?: string): SQL | undefined {
    return skillId ? eq(col, skillId) : undefined;
  }
}
