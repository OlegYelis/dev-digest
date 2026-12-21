import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

export type OwnerKind = 'agent' | 'skill';
export type Owner = { kind: OwnerKind; id: string };

export type CaseRow = typeof t.evalCases.$inferSelect;
export type CaseWrite = Pick<
  typeof t.evalCases.$inferInsert,
  'name' | 'inputDiff' | 'inputFiles' | 'inputMeta' | 'expectedOutput' | 'notes' | 'sourceFindingId'
>;
export type SuiteRunRow = typeof t.evalSuiteRuns.$inferSelect;
export type SuiteRunInsert = typeof t.evalSuiteRuns.$inferInsert;
export type CaseRunRow = typeof t.evalRuns.$inferSelect;
export type CaseRunInsert = Omit<typeof t.evalRuns.$inferInsert, 'runId'>;
export type SuiteRunWithOwner = { run: SuiteRunRow; ownerName: string };
export type CaseStatus = 'passed' | 'failed' | 'never_run';
export type CaseWithStatus = { case: CaseRow; status: CaseStatus; lastRun: CaseRunRow | null };
export type AgentRow = typeof t.agents.$inferSelect;
export type SkillRow = typeof t.skills.$inferSelect;
export type FindingSource = {
  finding: typeof t.findings.$inferSelect;
  reviewAgentId: string | null;
  /** The review's agent row still exists (agent_id has no FK, so it can dangle). */
  agentExists: boolean;
  pr: { id: string; title: string; body: string | null };
};

/** Thrown by `createSuiteRun` when a full run is already queued/running for the owner (AC-23). */
export class RunInProgressError extends Error {
  constructor(public readonly runId: string) {
    super('eval_run_in_progress');
  }
}

/** drizzle wraps the driver error in `cause`; 23505 = unique_violation. */
function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; cause?: { code?: string } };
  return (err?.code ?? err?.cause?.code) === '23505';
}

const RECALL_TREND_POINTS = 10;
const RECENT_RUNS_LIMIT = 20;

/** Eval data access: cases + dataset version, suite runs and their frozen per-case rows. */
export class EvalRepository {
  constructor(private db: Db) {}

  // ------------------------------------------------------------ cases

  /** Insert + dataset bump, one transaction. */
  async createCase(workspaceId: string, owner: Owner, w: CaseWrite): Promise<CaseRow> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .insert(t.evalCases)
        .values({ ...w, workspaceId, ownerKind: owner.kind, ownerId: owner.id })
        .returning();
      await this.bump(tx, workspaceId, owner);
      return row!;
    });
  }

  /** Update (revision + 1, updated_at) + dataset bump. Undefined when the case is not in the workspace. */
  async updateCase(workspaceId: string, id: string, w: CaseWrite): Promise<CaseRow | undefined> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(t.evalCases)
        .set({ ...w, revision: sql`${t.evalCases.revision} + 1`, updatedAt: new Date() })
        .where(and(eq(t.evalCases.id, id), eq(t.evalCases.workspaceId, workspaceId)))
        .returning();
      if (row) await this.bump(tx, workspaceId, { kind: row.ownerKind, id: row.ownerId });
      return row;
    });
  }

  /** Delete + dataset bump. Old runs keep their snapshot (eval_runs.case_id is SET NULL). */
  async deleteCase(workspaceId: string, id: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .delete(t.evalCases)
        .where(and(eq(t.evalCases.id, id), eq(t.evalCases.workspaceId, workspaceId)))
        .returning();
      if (row) await this.bump(tx, workspaceId, { kind: row.ownerKind, id: row.ownerId });
      return !!row;
    });
  }

  async getCase(workspaceId: string, id: string): Promise<CaseRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.id, id), eq(t.evalCases.workspaceId, workspaceId)));
    return row;
  }

  /** Case drafted from this finding (AC-5), by the indexed column. */
  async findCaseBySourceFinding(workspaceId: string, findingId: string): Promise<CaseRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalCases)
      .where(and(eq(t.evalCases.workspaceId, workspaceId), eq(t.evalCases.sourceFindingId, findingId)))
      .limit(1);
    return row;
  }

  async datasetVersion(workspaceId: string, owner: Owner): Promise<number> {
    const [row] = await this.db
      .select({ version: t.evalDatasets.version })
      .from(t.evalDatasets)
      .where(
        and(
          eq(t.evalDatasets.workspaceId, workspaceId),
          eq(t.evalDatasets.ownerKind, owner.kind),
          eq(t.evalDatasets.ownerId, owner.id),
        ),
      );
    return row?.version ?? 0;
  }

  /**
   * Cases of an owner (oldest first) with their status: the latest eval_runs row of the
   * CURRENT revision that passed or failed, else `never_run`.
   */
  async listCasesWithStatus(workspaceId: string, owner: Owner): Promise<CaseWithStatus[]> {
    const cases = await this.db
      .select()
      .from(t.evalCases)
      .where(
        and(
          eq(t.evalCases.workspaceId, workspaceId),
          eq(t.evalCases.ownerKind, owner.kind),
          eq(t.evalCases.ownerId, owner.id),
        ),
      )
      .orderBy(asc(t.evalCases.createdAt), asc(t.evalCases.id));
    if (cases.length === 0) return [];
    const runs = await this.db
      .selectDistinctOn([t.evalRuns.caseId])
      .from(t.evalRuns)
      .innerJoin(t.evalCases, eq(t.evalCases.id, t.evalRuns.caseId))
      .where(
        and(
          inArray(t.evalRuns.caseId, cases.map((c) => c.id)),
          eq(t.evalRuns.caseRevision, t.evalCases.revision),
          inArray(t.evalRuns.status, ['passed', 'failed']),
        ),
      )
      .orderBy(t.evalRuns.caseId, desc(t.evalRuns.ranAt));
    const last = new Map(runs.map((r) => [r.eval_runs.caseId, r.eval_runs]));
    return cases.map((c) => {
      const lastRun = last.get(c.id) ?? null;
      return { case: c, lastRun, status: (lastRun?.status as CaseStatus | undefined) ?? 'never_run' };
    });
  }

  // ------------------------------------------------------------ reads of other modules' rows

  /** Finding + its review's agent + the PR (all workspace-scoped through the review). */
  async findingSource(workspaceId: string, findingId: string): Promise<FindingSource | undefined> {
    const [row] = await this.db
      .select({
        finding: t.findings,
        reviewAgentId: t.reviews.agentId,
        agentId: t.agents.id,
        prId: t.pullRequests.id,
        prTitle: t.pullRequests.title,
        prBody: t.pullRequests.body,
      })
      .from(t.findings)
      .innerJoin(t.reviews, eq(t.reviews.id, t.findings.reviewId))
      .innerJoin(t.pullRequests, eq(t.pullRequests.id, t.reviews.prId))
      .leftJoin(t.agents, and(eq(t.agents.id, t.reviews.agentId), eq(t.agents.workspaceId, workspaceId)))
      .where(and(eq(t.findings.id, findingId), eq(t.reviews.workspaceId, workspaceId)));
    if (!row) return undefined;
    return {
      finding: row.finding,
      reviewAgentId: row.reviewAgentId,
      agentExists: row.agentId !== null,
      pr: { id: row.prId, title: row.prTitle, body: row.prBody },
    };
  }

  async getAgent(workspaceId: string, id: string): Promise<AgentRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.agents)
      .where(and(eq(t.agents.id, id), eq(t.agents.workspaceId, workspaceId)));
    return row;
  }

  /** An agent's skill links in order (all of them, enabled or not) with the skill rows. */
  async agentSkillLinks(agentId: string): Promise<Array<{ order: number; enabled: boolean; skill: SkillRow }>> {
    return this.db
      .select({ order: t.agentSkills.order, enabled: t.agentSkills.enabled, skill: t.skills })
      .from(t.agentSkills)
      .innerJoin(t.skills, eq(t.skills.id, t.agentSkills.skillId))
      .where(eq(t.agentSkills.agentId, agentId))
      .orderBy(asc(t.agentSkills.order));
  }

  async getSkill(workspaceId: string, id: string): Promise<SkillRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.id, id), eq(t.skills.workspaceId, workspaceId)));
    return row;
  }

  /** Host agent of a skill run: the first agent (by name) with this skill linked AND enabled. */
  async skillHostAgent(workspaceId: string, skillId: string): Promise<AgentRow | undefined> {
    const [row] = await this.db
      .select({ agent: t.agents })
      .from(t.agentSkills)
      .innerJoin(t.agents, eq(t.agents.id, t.agentSkills.agentId))
      .where(
        and(
          eq(t.agents.workspaceId, workspaceId),
          eq(t.agentSkills.skillId, skillId),
          eq(t.agentSkills.enabled, true),
        ),
      )
      .orderBy(asc(t.agents.name))
      .limit(1);
    return row?.agent;
  }

  // ------------------------------------------------------------ runs

  /**
   * Insert the suite run and its frozen per-case rows in one transaction. A second queued/running
   * full run for the owner trips the partial unique index → `RunInProgressError` with the existing id.
   */
  async createSuiteRun(run: SuiteRunInsert, snapshot: CaseRunInsert[]): Promise<SuiteRunRow> {
    try {
      return await this.db.transaction(async (tx) => {
        const [row] = await tx.insert(t.evalSuiteRuns).values(run).returning();
        if (snapshot.length) await tx.insert(t.evalRuns).values(snapshot.map((s) => ({ ...s, runId: row!.id })));
        return row!;
      });
    } catch (e) {
      if (isUniqueViolation(e)) {
        // The failed transaction is rolled back, so look up the winner on a fresh connection.
        const active = await this.activeFullRun(run.workspaceId, { kind: run.ownerKind, id: run.ownerId });
        if (active) throw new RunInProgressError(active.id);
      }
      throw e;
    }
  }

  async activeFullRun(workspaceId: string, owner: Owner): Promise<SuiteRunRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.evalSuiteRuns)
      .where(
        and(
          eq(t.evalSuiteRuns.workspaceId, workspaceId),
          eq(t.evalSuiteRuns.ownerKind, owner.kind),
          eq(t.evalSuiteRuns.ownerId, owner.id),
          eq(t.evalSuiteRuns.scope, 'full'),
          inArray(t.evalSuiteRuns.status, ['queued', 'running']),
        ),
      );
    return row;
  }

  async markRunning(runId: string): Promise<void> {
    await this.db.update(t.evalSuiteRuns).set({ status: 'running' }).where(eq(t.evalSuiteRuns.id, runId));
  }

  /** Write one case's outcome (status, findings, metrics, cost, error). */
  async saveCaseResult(evalRunId: string, patch: Partial<CaseRunInsert>): Promise<void> {
    await this.db.update(t.evalRuns).set(patch).where(eq(t.evalRuns.id, evalRunId));
  }

  /** Final status + totals of the suite run; `finished_at` defaults to now. */
  async finishRun(runId: string, patch: Partial<SuiteRunInsert>): Promise<void> {
    await this.db
      .update(t.evalSuiteRuns)
      .set({ finishedAt: new Date(), ...patch })
      .where(eq(t.evalSuiteRuns.id, runId));
  }

  /** Boot reaper (FM6): queued/running runs from a dead process become `failed`/"interrupted". */
  async reapInterrupted(): Promise<number> {
    return this.db.transaction(async (tx) => {
      const reaped = await tx
        .update(t.evalSuiteRuns)
        .set({ status: 'failed', error: 'interrupted', finishedAt: new Date() })
        .where(inArray(t.evalSuiteRuns.status, ['queued', 'running']))
        .returning({ id: t.evalSuiteRuns.id });
      if (reaped.length) {
        await tx
          .update(t.evalRuns)
          .set({ status: 'errored', error: 'interrupted' })
          .where(and(inArray(t.evalRuns.runId, reaped.map((r) => r.id)), eq(t.evalRuns.status, 'pending')));
      }
      return reaped.length;
    });
  }

  /** Runs of an owner started within `sinceDays`, newest first. */
  async listRuns(
    workspaceId: string,
    owner: Owner,
    sinceDays: number,
    scope: 'full' | 'case' = 'full',
  ): Promise<SuiteRunWithOwner[]> {
    const since = new Date(Date.now() - sinceDays * 86_400_000);
    return this.runsWithOwnerName(
      and(
        eq(t.evalSuiteRuns.workspaceId, workspaceId),
        eq(t.evalSuiteRuns.ownerKind, owner.kind),
        eq(t.evalSuiteRuns.ownerId, owner.id),
        eq(t.evalSuiteRuns.scope, scope),
        gte(t.evalSuiteRuns.startedAt, since),
      ),
    );
  }

  /** One run with its per-case snapshot rows. */
  async runDetail(
    workspaceId: string,
    id: string,
  ): Promise<{ run: SuiteRunRow; ownerName: string; cases: CaseRunRow[] } | undefined> {
    const [found] = await this.runsWithOwnerName(
      and(eq(t.evalSuiteRuns.id, id), eq(t.evalSuiteRuns.workspaceId, workspaceId)),
    );
    if (!found) return undefined;
    const cases = await this.db
      .select()
      .from(t.evalRuns)
      .where(eq(t.evalRuns.runId, id))
      .orderBy(asc(t.evalRuns.caseName), asc(t.evalRuns.id));
    return { ...found, cases };
  }

  /**
   * Workspace dashboard data: every agent with >= 1 case (disabled ones too) with its latest full
   * run (any status) and recall of its last completed runs (oldest first), plus recent full runs of
   * all owners, skills included. Case-scope runs are excluded (AC-20).
   */
  async workspaceDashboardRows(workspaceId: string): Promise<{
    agents: Array<{ id: string; name: string; model: string; enabled: boolean; lastRun: SuiteRunRow | null; recallTrend: number[] }>;
    recentRuns: SuiteRunWithOwner[];
  }> {
    const owners = await this.db
      .select({ id: t.agents.id, name: t.agents.name, model: t.agents.model, enabled: t.agents.enabled })
      .from(t.agents)
      .where(
        and(
          eq(t.agents.workspaceId, workspaceId),
          sql`exists (select 1 from ${t.evalCases} c where c.owner_kind = 'agent' and c.owner_id = ${t.agents.id})`,
        ),
      )
      .orderBy(asc(t.agents.name));
    const runs = owners.length
      ? await this.db
          .select()
          .from(t.evalSuiteRuns)
          .where(
            and(
              eq(t.evalSuiteRuns.workspaceId, workspaceId),
              eq(t.evalSuiteRuns.ownerKind, 'agent'),
              eq(t.evalSuiteRuns.scope, 'full'),
              inArray(t.evalSuiteRuns.ownerId, owners.map((o) => o.id)),
            ),
          )
          .orderBy(desc(t.evalSuiteRuns.startedAt))
      : [];
    const agents = owners.map((o) => {
      const mine = runs.filter((r) => r.ownerId === o.id); // newest first
      const recallTrend = mine
        .filter((r) => r.status === 'completed' && r.recall !== null)
        .slice(0, RECALL_TREND_POINTS)
        .reverse()
        .map((r) => r.recall as number);
      return { ...o, lastRun: mine[0] ?? null, recallTrend };
    });
    const recentRuns = await this.runsWithOwnerName(
      and(eq(t.evalSuiteRuns.workspaceId, workspaceId), eq(t.evalSuiteRuns.scope, 'full')),
      RECENT_RUNS_LIMIT,
    );
    return { agents, recentRuns };
  }

  /** Remove an owner's cases, runs (per-case rows cascade) and dataset counter (AC-50, A-3). */
  async deleteByOwner(workspaceId: string, owner: Owner): Promise<void> {
    await this.db.transaction(async (tx) => {
      const own = <T extends typeof t.evalSuiteRuns | typeof t.evalCases | typeof t.evalDatasets>(tbl: T) =>
        and(
          eq(tbl.workspaceId, workspaceId),
          eq(tbl.ownerKind, owner.kind),
          eq(tbl.ownerId, owner.id),
        );
      await tx.delete(t.evalSuiteRuns).where(own(t.evalSuiteRuns));
      await tx.delete(t.evalCases).where(own(t.evalCases));
      await tx.delete(t.evalDatasets).where(own(t.evalDatasets));
    });
  }

  // ------------------------------------------------------------ internals

  /** Suite runs joined to the owner's display name (agent or skill), newest first. */
  private async runsWithOwnerName(where: ReturnType<typeof and>, limit?: number): Promise<SuiteRunWithOwner[]> {
    const q = this.db
      .select({
        run: t.evalSuiteRuns,
        agentName: t.agents.name,
        skillName: t.skills.name,
      })
      .from(t.evalSuiteRuns)
      .leftJoin(
        t.agents,
        and(eq(t.evalSuiteRuns.ownerKind, 'agent'), eq(t.agents.id, t.evalSuiteRuns.ownerId)),
      )
      .leftJoin(
        t.skills,
        and(eq(t.evalSuiteRuns.ownerKind, 'skill'), eq(t.skills.id, t.evalSuiteRuns.ownerId)),
      )
      .where(where)
      .orderBy(desc(t.evalSuiteRuns.startedAt));
    const rows = await (limit ? q.limit(limit) : q);
    return rows.map((r) => ({ run: r.run, ownerName: r.agentName ?? r.skillName ?? '' }));
  }

  /** Dataset version + 1 (upsert), inside the caller's transaction. */
  private async bump(
    tx: Pick<Db, 'insert'>,
    workspaceId: string,
    owner: Owner,
  ): Promise<void> {
    await tx
      .insert(t.evalDatasets)
      .values({ workspaceId, ownerKind: owner.kind, ownerId: owner.id, version: 1, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [t.evalDatasets.ownerKind, t.evalDatasets.ownerId],
        set: { version: sql`${t.evalDatasets.version} + 1`, updatedAt: new Date() },
      });
  }
}
