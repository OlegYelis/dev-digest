import type { EvalExpectationItem, LLMProvider, Provider } from '@devdigest/shared';
import { parseUnifiedDiff, reviewPullRequest } from '../../platform/review.js';
import type { EvalRepository } from './repository.js';
import { EVAL_CASE_TIMEOUT_MS } from './constants.js';
import { scoreCase, scoreRun, type RunCaseInput } from './scoring.js';

/** Minimal logger (pino-compatible). Info logs carry ids, counts, status and cost only (NFR-6). */
export type Logger = {
  info: (obj: unknown, msg?: string) => void;
  error: (obj: unknown, msg?: string) => void;
};

/** The slice of the repository the executor uses, so tests can pass an in-memory fake. */
export type EvalRunStore = Pick<EvalRepository, 'runDetail' | 'markRunning' | 'saveCaseResult' | 'finishRun'>;

export interface EvalExecutorDeps {
  store: EvalRunStore;
  getLlm: (provider: Provider) => Promise<LLMProvider>;
  logger: Logger;
  caseTimeoutMs?: number;
  maxRetries?: number;
}

/** The frozen agent config stored on the run (written by the service). */
type StoredConfig = {
  system_prompt: string;
  strategy: string;
  skills?: Array<{ name: string; injected: boolean; body?: string }>;
};

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T> => {
  let timer: NodeJS.Timeout;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timeout')), ms);
  });
  return Promise.race([p, deadline]).finally(() => clearTimeout(timer));
};

/** Runs a queued eval run in the background; never throws (the run is marked failed instead). */
export class EvalRunExecutor {
  constructor(private deps: EvalExecutorDeps) {}

  async execute(workspaceId: string, runId: string): Promise<void> {
    const { store, logger } = this.deps;
    try {
      await this.run(workspaceId, runId);
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e);
      logger.error({ runId }, 'eval run failed');
      try {
        await store.finishRun(runId, { status: 'failed', error });
      } catch {
        logger.error({ runId }, 'could not mark eval run failed');
      }
    }
  }

  private async run(workspaceId: string, runId: string): Promise<void> {
    const { store, logger } = this.deps;
    const detail = await store.runDetail(workspaceId, runId);
    if (!detail) throw new Error('run not found');
    const { run, cases } = detail;
    const started = Date.now();
    await store.markRunning(runId);

    const config = run.configSnapshot as StoredConfig;
    const skills = (config.skills ?? [])
      .filter((s) => s.injected && s.body)
      .map((s) => `### Skill: ${s.name}\n${s.body}`);
    const llm = await this.deps.getLlm(run.provider as Provider);
    const timeoutMs = this.deps.caseTimeoutMs ?? EVAL_CASE_TIMEOUT_MS;

    const results: RunCaseInput[] = [];
    // Iterate the frozen snapshot rows: later case edits never reach this run (AC-18).
    for (const row of cases) {
      const caseStart = Date.now();
      const meta = (row.inputMeta ?? {}) as { pr_title?: string; pr_body?: string };
      const expected = row.expectedOutput as EvalExpectationItem[];
      let outcome;
      try {
        outcome = await withTimeout(
          reviewPullRequest({
            systemPrompt: config.system_prompt,
            model: run.model,
            diff: parseUnifiedDiff(row.inputDiff),
            llm,
            strategy: config.strategy as 'auto' | 'single-pass' | 'map-reduce',
            ...(skills.length ? { skills } : {}),
            ...(meta.pr_body ? { prDescription: meta.pr_body } : {}),
            ...(meta.pr_title ? { task: `Review the pull request "${meta.pr_title}".` } : {}),
            ...(this.deps.maxRetries !== undefined ? { maxRetries: this.deps.maxRetries } : {}),
          }),
          timeoutMs,
        );
      } catch (e) {
        // An errored case has no engine-reported cost, so it counts as null (A-6).
        const error = e instanceof Error ? e.message : String(e);
        await store.saveCaseResult(row.id, {
          status: 'errored',
          error,
          costUsd: null,
          durationMs: Date.now() - caseStart,
        });
        results.push({ errored: true, cost_usd: null });
        continue;
      }

      const kept = outcome.review.findings;
      const score = scoreCase(expected, kept, outcome.dropped);
      await store.saveCaseResult(row.id, {
        status: score.pass ? 'passed' : 'failed',
        pass: score.pass,
        recall: ratio(score.matched.length, score.mustFind),
        precision: ratio(score.tp, score.tp + score.fp),
        citationAccuracy: ratio(score.kept, score.kept + score.dropped),
        keptCount: score.kept,
        unlabeled: score.unlabeled,
        actualOutput: {
          kept,
          dropped: outcome.dropped,
          matched: score.matched,
          missed: score.missed,
          violated: score.violated,
        },
        durationMs: Date.now() - caseStart,
        costUsd: outcome.costUsd,
      });
      results.push({ errored: false, score, cost_usd: outcome.costUsd });
    }

    const totals = scoreRun(results);
    const status =
      totals.errored === 0 ? 'completed' : totals.errored === totals.cases_total ? 'failed' : 'partial';
    await store.finishRun(runId, {
      status,
      ...(status === 'failed' ? { error: 'all cases errored' } : {}),
      recall: totals.recall,
      precision: totals.precision,
      citationAccuracy: totals.citation_accuracy,
      invalidCitations: totals.invalid_citations,
      unlabeled: totals.unlabeled,
      casesPassed: totals.cases_passed,
      casesTotal: totals.cases_total,
      errored: totals.errored,
      costUsd: totals.cost_usd,
      durationMs: Date.now() - started,
    });
    logger.info(
      { runId, status, cases: totals.cases_total, errored: totals.errored, costUsd: totals.cost_usd },
      'eval run finished',
    );
  }
}
