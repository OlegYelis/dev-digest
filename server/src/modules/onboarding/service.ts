import { stat } from 'node:fs/promises';
import { Onboarding, type OnboardingSection } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import { renderPrompt } from '../../platform/prompts.js';
import { OnboardingRepository } from './repository.js';
import { collectCheckoutFacts } from './facts.js';
import { mergeNarrative } from './merge.js';
import {
  buildFactsPrompt,
  buildReadingPath,
  buildSkeleton,
  flattenChains,
  hasRunFacts,
  hotnessAvailable,
  sectionsList,
} from './helpers.js';
import {
  CAPS,
  LLM_MAX_REPAIRS,
  LLM_TIMEOUT_MS,
  OnboardingNarrative,
  type GraphInfo,
  type OnboardingFacts,
} from './constants.js';

/** The slice of the request logger the service needs (keeps Fastify out of the application ring). */
export interface Logger {
  warn(obj: object, msg: string): void;
}

/** The stored shape: the DTO without the DB-owned `generated_at`. */
const StoredOnboarding = Onboarding.omit({ generated_at: true });
type StoredOnboarding = typeof StoredOnboarding._type;

/** The rendered system prompt (kinds + English output language). */
export const systemPrompt = (): Promise<string> =>
  renderPrompt('onboarding.system.md', { sections: sectionsList(), language: 'English' });

/** Reject after `ms`; the timer is always cleared. The losing promise is left to finish, its result ignored (F1). */
async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  p.catch(() => undefined); // a late rejection after the timeout must not be unhandled
  try {
    return await Promise.race([
      p,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`LLM call timed out after ${ms} ms`)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Onboarding tour: checkout facts + repo-intel facts → deterministic skeleton → at most one
 * structured LLM call → merge. GET never generates. Single API instance assumed (in-memory in-flight set).
 */
export class OnboardingService {
  private repo: OnboardingRepository;
  private inFlight = new Set<string>();
  private llmTimeoutMs: number;

  constructor(
    private container: Container,
    opts: { llmTimeoutMs?: number } = {},
  ) {
    this.repo = new OnboardingRepository(container.db);
    this.llmTimeoutMs = opts.llmTimeoutMs ?? LLM_TIMEOUT_MS;
  }

  async get(workspaceId: string, repoId: string): Promise<Onboarding> {
    if (!(await this.repo.repoById(workspaceId, repoId))) throw new NotFoundError('Repo not found');
    const row = await this.repo.getTour(repoId);
    const parsed = row ? StoredOnboarding.safeParse(row.json) : null;
    if (!row || !parsed?.success) throw new NotFoundError('No onboarding tour yet');
    return { ...parsed.data, generated_at: row.generatedAt.toISOString() };
  }

  async generate(
    workspaceId: string,
    repoId: string,
    log: Logger,
  ): Promise<Onboarding> {
    // check + add happen before the first await, so two concurrent POSTs can't both pass (A2)
    if (this.inFlight.has(repoId)) throw new AppError('in_progress', 'Generation already running', 409);
    this.inFlight.add(repoId);
    try {
      return await this.run(workspaceId, repoId, log);
    } finally {
      this.inFlight.delete(repoId);
    }
  }

  private async run(
    workspaceId: string,
    repoId: string,
    log: Logger,
  ): Promise<Onboarding> {
    const repo = await this.repo.repoById(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    const noCheckout = () => new AppError('no_checkout', 'Repo has no checkout on disk', 409);
    if (!repo.clonePath) throw noCheckout();
    const isDir = await stat(repo.clonePath).then((s) => s.isDirectory(), () => false);
    if (!isDir) throw noCheckout();

    const ri = this.container.repoIntel;
    const flagOn = this.container.config.repoIntelEnabled;
    const state = await ri.getIndexState(repoId);
    const indexOk = state.status === 'full' || state.status === 'partial';
    const indexReason = !flagOn ? 'flag_off' : indexOk ? null : (state.reason ?? state.degradedReason ?? 'no_data');

    // Graph facts only from a usable index; the facade returns [] when the flag is off.
    const topPaths = indexOk ? await ri.getTopFilesByRank(repoId, CAPS.reading) : [];
    const [ranks, stats, chains, routes] = indexOk
      ? await Promise.all([
          ri.getFileRank(repoId, topPaths),
          ri.getFileStats(repoId, topPaths),
          ri.getCriticalPaths(repoId),
          ri.getEndpoints(repoId),
        ])
      : [[], [], [], []];
    const readingPath = buildReadingPath(topPaths, ranks, stats);
    const criticalPaths = flattenChains(chains);
    const graph: GraphInfo = {
      usable: flagOn && indexOk && readingPath.length > 0 && criticalPaths.length > 0,
      reason: !flagOn ? 'flag_off' : !indexOk ? indexReason : 'no_data',
    };

    const { fileSet, ...checkout } = await collectCheckoutFacts(repo.clonePath);
    const facts: OnboardingFacts = {
      ...checkout,
      routes: routes.slice(0, CAPS.routes),
      readingPath,
      criticalPaths,
    };
    const skeleton = buildSkeleton(facts, graph);

    let sections: OnboardingSection[] = skeleton;
    let status: StoredOnboarding['status'] = 'skeleton';
    let reason: StoredOnboarding['reason'] = null;
    if (!indexOk) {
      reason = 'index_unavailable';
    } else {
      const narrative = await this.narrate(workspaceId, facts, log);
      if (narrative === 'no_api_key' || narrative === 'llm_failed') {
        reason = narrative;
      } else {
        const known = new Set([...fileSet, ...readingPath.map((f) => f.path), ...criticalPaths]);
        sections = mergeNarrative(skeleton, narrative, {
          fileSet: known,
          scripts: facts.packages.flatMap((p) => p.scripts.map((s) => ({ dir: p.dir, name: s.name }))),
          hasRunFacts: hasRunFacts(facts),
        });
        status = state.status as 'full' | 'partial';
      }
    }

    const stored: StoredOnboarding = {
      sections,
      status,
      reason,
      index_reason: indexReason,
      files_indexed: state.filesIndexed,
      files_skipped: state.filesSkipped,
      index_sha: state.lastIndexedSha || null,
      hotness_available: hotnessAvailable(stats),
    };
    const row = await this.repo.upsertTour(repoId, stored);
    if (!row) throw new NotFoundError('Repo not found'); // deleted mid-generation (EC-10)
    return { ...stored, generated_at: row.generatedAt.toISOString() };
  }

  /** At most one structured call. Never logs fact text. */
  private async narrate(
    workspaceId: string,
    facts: OnboardingFacts,
    log: Logger,
  ): Promise<OnboardingNarrative | 'no_api_key' | 'llm_failed'> {
    const { provider, model } = await this.container.featureModel(workspaceId, 'onboarding');
    let llm;
    try {
      llm = await this.container.llm(provider);
    } catch (err) {
      if (err instanceof ConfigError) return 'no_api_key';
      throw err;
    }
    try {
      const res = await withTimeout(
        llm.completeStructured({
          model,
          schema: OnboardingNarrative,
          schemaName: 'OnboardingNarrative',
          timeoutMs: LLM_TIMEOUT_MS,
          maxRetries: LLM_MAX_REPAIRS,
          messages: [
            { role: 'system', content: await systemPrompt() },
            { role: 'user', content: buildFactsPrompt(facts) },
          ],
        }),
        this.llmTimeoutMs,
      );
      return OnboardingNarrative.parse(res.data); // applies the schema defaults the port type does not carry
    } catch (err) {
      log.warn({ errName: (err as Error).name }, 'onboarding: LLM call failed, storing skeleton');
      return 'llm_failed';
    }
  }
}
