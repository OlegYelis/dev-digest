import {
  EVAL_LIMITS,
  type EvalCase,
  type EvalCaseDraft,
  type EvalCaseInput,
  type EvalCaseListItem,
  type EvalDashboard,
  type EvalRunAllResult,
  type EvalRunDetail,
  type EvalRunStarted,
  type EvalWorkspaceDashboard,
  type Provider,
} from '@devdigest/shared';
import { scanForInjection } from '@devdigest/reviewer-core';
import type { Container } from '../../platform/container.js';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import { EvalRepository, RunInProgressError, type CaseRow, type Owner, type OwnerKind } from './repository.js';
import { EvalRunExecutor, type Logger } from './run-executor.js';
import { EVAL_ERROR_CODES, TIME_WINDOWS } from './constants.js';
import {
  buildDraft,
  configSnapshot,
  deltaPts,
  regressionAlert,
  toCaseDto,
  toCaseListItem,
  toCaseResult,
  toConfigView,
  toSummaryDto,
  toTrendPoint,
  validateCaseInput,
} from './helpers.js';

const noopLogger: Logger = { info: () => undefined, error: () => undefined };

const invalid = (field: string, message: string) =>
  new AppError(EVAL_ERROR_CODES.caseInvalid, message, 400, { field });

/** Eval cases, runs and dashboards. Runs execute in the background through `EvalRunExecutor`. */
export class EvalService {
  private repo: EvalRepository;

  constructor(
    private container: Container,
    private logger: Logger = noopLogger,
  ) {
    this.repo = new EvalRepository(container.db);
  }

  // ------------------------------------------------------------ owners

  private async assertOwner(ws: string, owner: Owner): Promise<void> {
    const row =
      owner.kind === 'agent' ? await this.repo.getAgent(ws, owner.id) : await this.repo.getSkill(ws, owner.id);
    if (!row) throw new NotFoundError(`${owner.kind === 'agent' ? 'Agent' : 'Skill'} not found`);
  }

  // ------------------------------------------------------------ cases

  async listCases(ws: string, kind: OwnerKind, ownerId: string): Promise<EvalCaseListItem[]> {
    const owner = { kind, id: ownerId };
    await this.assertOwner(ws, owner);
    return (await this.repo.listCasesWithStatus(ws, owner)).map((c) => toCaseListItem(c.case, c.status, c.lastRun));
  }

  async getCase(ws: string, id: string): Promise<EvalCaseListItem> {
    const row = await this.repo.getCase(ws, id);
    if (!row) throw new NotFoundError('Eval case not found');
    const [item] = (await this.repo.listCasesWithStatus(ws, { kind: row.ownerKind, id: row.ownerId })).filter(
      (c) => c.case.id === id,
    );
    return toCaseListItem(row, item?.status ?? 'never_run', item?.lastRun ?? null);
  }

  async createCase(ws: string, input: EvalCaseInput): Promise<EvalCase> {
    const owner = { kind: input.owner_kind, id: input.owner_id };
    await this.assertOwner(ws, owner);
    const row = await this.repo.createCase(ws, owner, await this.normalize(ws, owner, input));
    return toCaseDto(row);
  }

  /** The owner of an existing case is immutable; `owner_*` in the body is ignored. */
  async updateCase(ws: string, id: string, input: EvalCaseInput): Promise<EvalCase> {
    const existing = await this.repo.getCase(ws, id);
    if (!existing) throw new NotFoundError('Eval case not found');
    const owner = { kind: existing.ownerKind, id: existing.ownerId };
    const row = await this.repo.updateCase(ws, id, await this.normalize(ws, owner, input));
    if (!row) throw new NotFoundError('Eval case not found');
    return toCaseDto(row);
  }

  async deleteCase(ws: string, id: string): Promise<{ ok: true }> {
    if (!(await this.repo.deleteCase(ws, id))) throw new NotFoundError('Eval case not found');
    return { ok: true };
  }

  /** Validate (400 `eval_case_invalid` + `details.field`) and build the row to write. */
  private async normalize(ws: string, owner: Owner, input: EvalCaseInput) {
    const v = validateCaseInput(input);
    if (!v.ok) throw invalid(v.field, v.message);
    const findingId = v.meta?.source_finding_id;
    if (findingId) {
      // FM19: the finding must be in this workspace and belong to a review of the case owner.
      const src = await this.repo.findingSource(ws, findingId);
      if (!src || owner.kind !== 'agent' || !src.agentExists || src.reviewAgentId !== owner.id) {
        throw invalid('input_meta.source_finding_id', 'Finding does not belong to this agent');
      }
    }
    return {
      name: v.name,
      inputDiff: v.diff,
      inputFiles: v.files,
      inputMeta: v.meta,
      expectedOutput: v.items,
      notes: v.notes,
      sourceFindingId: findingId ?? null,
    };
  }

  /** Prefilled case for a finding; nothing is persisted (AC-2). */
  async draftFromFinding(ws: string, findingId: string): Promise<EvalCaseDraft> {
    const src = await this.repo.findingSource(ws, findingId);
    if (!src) throw new NotFoundError('Finding not found');
    if (!src.reviewAgentId || !src.agentExists) {
      throw new AppError(EVAL_ERROR_CODES.sourceAgentMissing, 'The review agent no longer exists', 400);
    }
    const existing = await this.repo.findCaseBySourceFinding(ws, findingId);
    const files = await this.container.reviewRepo.getPrFiles(src.pr.id);
    const patch = files.find((f) => f.path === src.finding.file)?.patch;
    if (!patch) {
      throw new AppError(EVAL_ERROR_CODES.diffUnavailable, 'The diff for this finding is unavailable', 422);
    }
    return {
      existing_case_id: existing?.id ?? null,
      input: buildDraft({ finding: src.finding, agentId: src.reviewAgentId, pr: src.pr }, patch),
    };
  }

  // ------------------------------------------------------------ runs

  private executor(): EvalRunExecutor {
    return new EvalRunExecutor({
      store: this.repo,
      getLlm: (p: Provider) => this.container.llm(p),
      logger: this.logger,
    });
  }

  async startRun(ws: string, kind: OwnerKind, ownerId: string, opts: { case_id?: string } = {}): Promise<EvalRunStarted> {
    const owner = { kind, id: ownerId };
    const skill = kind === 'skill' ? await this.repo.getSkill(ws, ownerId) : undefined;
    const agent =
      kind === 'agent' ? await this.repo.getAgent(ws, ownerId) : skill ? await this.repo.skillHostAgent(ws, ownerId) : undefined;
    if (kind === 'agent' && !agent) throw new NotFoundError('Agent not found');
    if (kind === 'skill' && !skill) throw new NotFoundError('Skill not found');

    const all = (await this.repo.listCasesWithStatus(ws, owner)).map((c) => c.case);
    const cases: CaseRow[] = opts.case_id ? all.filter((c) => c.id === opts.case_id) : all;
    if (opts.case_id && cases.length === 0) throw new NotFoundError('Eval case not found');
    if (cases.length === 0) throw new AppError(EVAL_ERROR_CODES.noCases, 'There are no eval cases to run', 400);
    if (cases.length > EVAL_LIMITS.casesPerRun) {
      throw new AppError(EVAL_ERROR_CODES.tooManyCases, `At most ${EVAL_LIMITS.casesPerRun} cases per run`, 400);
    }

    if (skill) {
      if (!agent) throw new AppError(EVAL_ERROR_CODES.skillNoHostAgent, 'No agent uses this skill', 400);
      if (scanForInjection(skill.name, skill.description, skill.body).length) {
        throw new AppError(EVAL_ERROR_CODES.skillFlagged, 'This skill is blocked by the injection scan', 400);
      }
    }
    if (!agent) throw new NotFoundError('Agent not found');

    try {
      await this.container.llm(agent.provider);
    } catch (e) {
      if (e instanceof ConfigError) throw new AppError(EVAL_ERROR_CODES.configError, e.message, 400);
      throw e;
    }

    // Agent runs inject linked + enabled + unflagged skills (as reviews do); skill runs only the skill.
    const links = await this.repo.agentSkillLinks(agent.id);
    const injected = new Set(
      links
        .filter((l) =>
          skill
            ? l.skill.id === skill.id
            : l.enabled &&
              l.skill.enabled &&
              scanForInjection(l.skill.name, l.skill.description, l.skill.body).length === 0,
        )
        .map((l) => l.skill.id),
    );

    try {
      const run = await this.repo.createSuiteRun(
        {
          workspaceId: ws,
          ownerKind: kind,
          ownerId,
          scope: opts.case_id ? 'case' : 'full',
          caseId: opts.case_id ?? null,
          status: 'queued',
          agentId: agent.id,
          agentVersion: agent.version,
          skillVersion: skill?.version ?? null,
          provider: agent.provider,
          model: agent.model,
          configSnapshot: configSnapshot(agent, links, injected),
          datasetVersion: await this.repo.datasetVersion(ws, owner),
          casesTotal: cases.length,
        },
        cases.map((c) => ({
          caseId: c.id,
          caseName: c.name,
          caseRevision: c.revision,
          inputDiff: c.inputDiff ?? '',
          inputMeta: c.inputMeta,
          expectedOutput: c.expectedOutput,
        })),
      );
      void this.executor().execute(ws, run.id);
      return { run_id: run.id };
    } catch (e) {
      if (e instanceof RunInProgressError) {
        throw new AppError(EVAL_ERROR_CODES.runInProgress, 'A run is already in progress', 409, { run_id: e.runId });
      }
      throw e;
    }
  }

  /** One full run per agent; agents that cannot start are reported, never all-or-nothing (AC-48). */
  async runAll(ws: string, agentIds?: string[]): Promise<EvalRunAllResult> {
    const out: EvalRunAllResult = { started: [], skipped: [] };
    const agents = agentIds
      ? agentIds.map((id) => ({ id, name: '' }))
      : (await this.container.agentsRepo.list(ws)).map((a) => ({ id: a.id, name: a.name }));
    for (const a of agents) {
      try {
        const { run_id } = await this.startRun(ws, 'agent', a.id);
        out.started.push({ run_id, owner_id: a.id });
      } catch (e) {
        const reason =
          e instanceof AppError && e.code === EVAL_ERROR_CODES.noCases
            ? 'no_cases'
            : e instanceof AppError && e.code === EVAL_ERROR_CODES.runInProgress
              ? 'in_progress'
              : e instanceof AppError && e.code === EVAL_ERROR_CODES.configError
                ? 'no_key'
                : e instanceof AppError
                  ? 'not_runnable'
                  : null;
        if (!reason) throw e;
        out.skipped.push({ owner_id: a.id, owner_name: a.name, reason });
      }
    }
    return out;
  }

  async getRun(ws: string, id: string): Promise<EvalRunDetail> {
    const d = await this.repo.runDetail(ws, id);
    if (!d) throw new NotFoundError('Eval run not found');
    return {
      ...toSummaryDto(d.run, d.ownerName),
      config: toConfigView(d.run.configSnapshot),
      cases: d.cases.map(toCaseResult),
    };
  }

  /** Boot reaper (FM6). */
  reapInterrupted(): Promise<number> {
    return this.repo.reapInterrupted();
  }

  // ------------------------------------------------------------ dashboards

  async workspaceDashboard(ws: string): Promise<EvalWorkspaceDashboard> {
    const d = await this.repo.workspaceDashboardRows(ws);
    return {
      agents: d.agents.map((a) => ({
        agent_id: a.id,
        name: a.name,
        model: a.model,
        enabled: a.enabled,
        last_run: a.lastRun ? toSummaryDto(a.lastRun, a.name) : null,
        recall_trend: a.recallTrend,
      })),
      recent_runs: d.recentRuns.map((r) => toSummaryDto(r.run, r.ownerName)),
    };
  }

  /** Agent dashboard over full runs in the window; cards, deltas and the banner use `completed` runs only (P-7). */
  async agentDashboard(ws: string, agentId: string, days: number): Promise<EvalDashboard> {
    const agent = await this.repo.getAgent(ws, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const window = (TIME_WINDOWS as readonly number[]).includes(days) ? days : 30;
    const owner = { kind: 'agent' as const, id: agentId };
    const [rows, cases, datasetVersion] = await Promise.all([
      this.repo.listRuns(ws, owner, window, 'full'),
      this.repo.listCasesWithStatus(ws, owner),
      this.repo.datasetVersion(ws, owner),
    ]);
    const recent = rows.map((r) => toSummaryDto(r.run, r.ownerName)); // newest first
    const completed = recent.filter((r) => r.status === 'completed');
    const [latest, previous] = completed;
    return {
      owner_kind: 'agent',
      owner_id: agentId,
      owner_name: agent.name,
      model: agent.model,
      runs_total: recent.length,
      dataset_version: datasetVersion,
      cases_total: cases.length,
      current: {
        recall: latest?.recall ?? null,
        precision: latest?.precision ?? null,
        citation_accuracy: latest?.citation_accuracy ?? null,
        traces_passed: latest?.cases_passed ?? 0,
        traces_total: latest?.cases_total ?? 0,
        cost_usd: latest?.cost_usd ?? null,
      },
      delta: {
        recall: deltaPts(latest?.recall ?? null, previous?.recall ?? null),
        precision: deltaPts(latest?.precision ?? null, previous?.precision ?? null),
        citation_accuracy: deltaPts(latest?.citation_accuracy ?? null, previous?.citation_accuracy ?? null),
      },
      trend: [...completed].reverse().map(toTrendPoint),
      recent_runs: recent,
      alert: regressionAlert(latest, previous),
    };
  }
}
