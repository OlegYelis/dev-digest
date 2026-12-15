import { PrBriefStored, type BriefMissingInput, type PrBriefRecord, type Provider } from '@devdigest/shared';
import { extractIssueRefs, scanForInjection } from '@devdigest/reviewer-core';
import type { Container } from '../../platform/container.js';
import { loadPromptTemplate } from '../../platform/prompts.js';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import { BriefRepository } from './repository.js';
import { MAX_ISSUES, SOURCE_TIMEOUT_MS } from './constants.js';
import {
  allowedFiles,
  blastInput,
  briefModelRequest,
  buildBriefPrompt,
  callBriefModel,
  filterOutput,
  intentInput,
  rangesByPath,
  isTimeout,
  type TimedOut,
  resolveBriefDocPaths,
  toStored,
  withTimeout,
} from './helpers.js';

/** The slice of the request logger the service needs (keeps Fastify out of the application ring). */
export interface Logger {
  info(obj: object, msg: string): void;
  warn(obj: object, msg: string): void;
}

type Settled<T> = PromiseSettledResult<T | TimedOut>;
const timedOut = <T>(s: Settled<T>) => s.status === 'fulfilled' && isTimeout(s.value);
const value = <T>(s: Settled<T>): T | undefined =>
  s.status === 'fulfilled' && !isTimeout(s.value) ? (s.value as T) : undefined;

/** Reason for an optional source that did not produce data. */
const failReason = <T>(s: Settled<T>, fallback: string) => (timedOut(s) ? 'timeout' : fallback);

/** Log fields not known on a non-ok outcome (attempts/tokens/cost come from the model result, which does not exist). */
const LOG_EMPTY = {
  attempts: null,
  components: [],
  tokensEst: 0,
  tokensIn: null,
  tokensOut: null,
  costUsd: null,
  missing: [],
  truncated: false,
  droppedRisks: null,
  droppedFocus: null,
};

/** PR brief: one structured LLM call over facts (never hunks), cached per PR in `pr_brief`. */
export class BriefService {
  private repo: BriefRepository;
  /** PR ids with a generation in flight (one per PR; single API process). */
  private inFlight = new Set<string>();

  constructor(private container: Container) {
    this.repo = new BriefRepository(container.db);
  }

  async get(workspaceId: string, prId: string, logger?: Logger): Promise<PrBriefRecord | null> {
    const pull = await this.container.reviewRepo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const raw = await this.repo.get(prId);
    if (raw === null) return null;
    const stored = PrBriefStored.safeParse(raw);
    if (!stored.success) {
      logger?.warn({ prId }, 'brief: stored shape invalid');
      return null;
    }
    return { ...stored.data, pr_id: prId, stale: stored.data.head_sha !== pull.headSha };
  }

  async generate(workspaceId: string, prId: string, logger?: Logger): Promise<PrBriefRecord> {
    const c = this.container;
    const pull = await c.reviewRepo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');

    // has + add with no await between them; released in finally.
    if (this.inFlight.has(prId)) throw new AppError('brief_in_progress', 'A brief is already being generated for this PR', 409);
    this.inFlight.add(prId);
    try {
      return await this.run(workspaceId, prId, pull, logger);
    } finally {
      this.inFlight.delete(prId);
    }
  }

  private async run(
    workspaceId: string,
    prId: string,
    pull: NonNullable<Awaited<ReturnType<Container['reviewRepo']['getPull']>>>,
    logger?: Logger,
  ): Promise<PrBriefRecord> {
    const c = this.container;
    const started = Date.now();

    let choice;
    let llm;
    try {
      choice = await c.featureModel(workspaceId, 'risk_brief');
      llm = await c.llm(choice.provider as Provider);
    } catch (err) {
      if (!(err instanceof ConfigError)) throw err;
      logger?.warn(
        { ...LOG_EMPTY, prId, provider: choice?.provider ?? null, model: choice?.model ?? null, attempts: 0, durationMs: Date.now() - started, outcome: 'config_error' },
        'brief: generation call',
      );
      throw new AppError('config_error', err.message, 400);
    }

    const repo = await c.reviewRepo.getRepo(pull.repoId);
    if (!repo) throw new NotFoundError('Repository not found');
    const repoRef = { owner: repo.owner, name: repo.name };
    const src = <T>(fn: () => Promise<T>) => withTimeout(fn(), SOURCE_TIMEOUT_MS);

    const refs = extractIssueRefs(`${pull.title}\n${pull.body ?? ''}`, repoRef, MAX_ISSUES).filter(
      (r) => !(r.owner === repo.owner && r.name === repo.name && r.number === pull.number),
    );
    const github = c.github().catch((e: unknown) => {
      if (e instanceof ConfigError) return null;
      throw e;
    });
    github.catch(() => undefined);

    const [files, intentRow, blastS, issuesS, docsS] = await Promise.all([
      c.reviewRepo.getPrFiles(prId),
      c.reviewRepo.getIntent(prId),
      Promise.allSettled([src(() => c.blast.get(workspaceId, prId))]).then((r) => r[0]!),
      Promise.allSettled(
        refs.map((r) =>
          src(async () => {
            const gh = await github;
            if (!gh) return { reason: 'github_not_configured' } as const;
            const issue = await gh.getIssue({ owner: r.owner, name: r.name }, r.number);
            if (issue.is_pull_request) return { skip: true } as const; // EC-20
            return { text: `Issue #${issue.number}: ${issue.title}\n${issue.body ?? ''}` };
          }),
        ),
      ),
      src(async () => {
        const agents = await c.agentsRepo.listEnabled(workspaceId);
        const links = (
          await Promise.all(agents.map(async (a) => (await c.agentsRepo.linkedSkills(a.id)).map((l) => ({ ...l, agentId: a.id }))))
        ).flat();
        const paths = resolveBriefDocPaths(
          agents,
          links.map((l) => ({
            agentId: l.agentId,
            enabled: l.enabled,
            skill: {
              enabled: l.skill.enabled,
              flagged: scanForInjection(l.skill.name, l.skill.description, l.skill.body).length > 0,
              contextPaths: l.skill.contextPaths,
            },
          })),
        );
        return { paths, reads: paths.length ? await c.projectContext.readForRun(repo, paths) : [] };
      }).then(
        (v) => ({ status: 'fulfilled', value: v }) as Settled<{ paths: string[]; reads: Awaited<ReturnType<Container['projectContext']['readForRun']>> }>,
        (reason: unknown) => ({ status: 'rejected', reason }) as Settled<never>,
      ),
    ]);

    // ---- missing list + prompt inputs ------------------------------------
    const missing: BriefMissingInput[] = [];

    const intent = intentInput(intentRow, pull.headSha);
    if ('missing' in intent) missing.push({ input: 'intent', reason: intent.missing });

    let blastFull;
    let blast;
    const blastVal = value(blastS);
    if (blastVal) {
      blastFull = blastVal.blast;
      const b = blastInput(blastVal.blast);
      if ('missing' in b) missing.push({ input: 'blast', reason: b.missing });
      else blast = b;
    } else missing.push({ input: 'blast', reason: failReason(blastS, 'unavailable') });

    const issues: { ref: string; text: string }[] = [];
    issuesS.forEach((s, i) => {
      const r = refs[i]!;
      const ref = `${r.owner}/${r.name}#${r.number}`;
      const v = value(s);
      if (v?.text !== undefined) issues.push({ ref, text: v.text });
      else if (v?.skip) return;
      else if (v?.reason) missing.push({ input: 'issue', ref, reason: v.reason });
      else missing.push({ input: 'issue', ref, reason: failReason(s, 'not_found_or_forbidden') });
    });

    const docs: { path: string; content: string }[] = [];
    const docsVal = value(docsS);
    if (!docsVal) missing.push({ input: 'doc', reason: failReason(docsS, 'unavailable') });
    else {
      for (const r of docsVal.reads) {
        if (r.status === 'ok') docs.push({ path: r.path, content: r.content });
        else if (r.status === 'skipped') missing.push({ input: 'doc', ref: r.path, reason: r.reason });
        else missing.push({ input: 'doc', reason: 'no_checkout' });
      }
    }

    const prompt = buildBriefPrompt({
      system: await loadPromptTemplate('brief.system.md'),
      pr: { title: pull.title, body: pull.body ?? '', baseRef: pull.base, headRef: pull.branch },
      issues,
      ...('text' in intent ? { intent: intent.text } : {}),
      ...(blast ? { blast } : {}),
      files,
      docs,
    });
    for (const d of prompt.dropped) missing.push({ input: d.input, ref: d.ref, reason: 'over_budget' });

    // ---- the one model call ----------------------------------------------
    let res;
    try {
      res = await callBriefModel(llm, briefModelRequest(choice.model, prompt.messages, `${repo.owner}/${repo.name}#${pull.number}:brief`));
    } catch (err) {
      const failedComponents = prompt.components.map((x) => ({ name: x.name, tokens: Math.ceil(x.chars / 4) }));
      logger?.warn(
        {
          ...LOG_EMPTY,
          prId,
          provider: choice.provider,
          model: choice.model,
          components: failedComponents,
          tokensEst: failedComponents.reduce((n, x) => n + x.tokens, 0),
          durationMs: Date.now() - started,
          missing,
          truncated: prompt.truncated,
          outcome: 'failed',
        },
        'brief: generation call',
      );
      throw new AppError('brief_failed', `Brief generation failed: ${(err as Error).message}`, 502);
    }

    const filtered = filterOutput(res.data, allowedFiles(files.map((f) => f.path), blastFull), rangesByPath(files));
    const stored = toStored(filtered, {
      head_sha: pull.headSha,
      generated_at: new Date().toISOString(),
      provider: choice.provider,
      model: res.model,
      missing,
    });
    if (!(await this.repo.upsert(prId, stored))) throw new NotFoundError('Pull request not found'); // EC-23

    // Metadata only, never text.
    const components = prompt.components.map((x) => ({ name: x.name, tokens: Math.ceil(x.chars / 4) }));
    logger?.info(
      {
        prId,
        provider: choice.provider,
        model: res.model,
        attempts: res.attempts,
        components,
        tokensEst: components.reduce((n, x) => n + x.tokens, 0),
        tokensIn: res.tokensIn,
        tokensOut: res.tokensOut,
        costUsd: res.costUsd,
        durationMs: Date.now() - started,
        missing,
        truncated: prompt.truncated,
        droppedRisks: filtered.droppedRisks,
        droppedFocus: filtered.droppedFocus,
        outcome: 'ok',
      },
      'brief: generation call',
    );
    return { ...stored, pr_id: prId, stale: false };
  }
}
