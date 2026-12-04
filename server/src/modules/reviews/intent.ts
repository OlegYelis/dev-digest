import type { Container } from '../../platform/container.js';
import type { IntentSource, PrIntentRecord, Provider, UnifiedDiff } from '@devdigest/shared';
import { classifyIntent, outlineDiff, INTENT_BODY_MAX_CHARS, MAX_SOURCE_CHARS } from '@devdigest/reviewer-core';
import { AppError, ConfigError, NotFoundError } from '../../platform/errors.js';
import type { ReviewRepository, PullRow } from './repository.js';
import { loadDiff } from './diff-loader.js';
import {
  INTENT_DOC_MAX_BYTES,
  INTENT_LLM_TIMEOUT_MS,
} from './constants.js';
import {
  deriveConfidence,
  extractDocLinks,
  extractIssueRefs,
  redactRef,
  toIntentDto,
} from './helpers.js';

type RepoRow = NonNullable<Awaited<ReturnType<ReviewRepository['getRepo']>>>;
type IntentLogger = { info: (obj: unknown, msg?: string) => void };
type Resolved = { text: string } | { skip: string };
type Task = { source: IntentSource; run?: () => Promise<Resolved>; failReason?: (err: unknown) => string };

/** `fetch_failed: 404` from the URL fetcher's "returned HTTP 404" message. */
const fetchFailed = (err: unknown) =>
  `fetch_failed: ${/HTTP (\d+)/.exec((err as Error)?.message ?? '')?.[1] ?? 'error'}`;

/**
 * PR intent: gathers the PR's context (title, body, linked issues, plan/spec
 * docs, files outline), asks a cheap classifier model, stores the result per PR
 * with the head sha (staleness). Never fetches non-allowlisted hosts and never
 * logs source text.
 */
export class IntentService {
  constructor(
    private container: Container,
    private repo: ReviewRepository,
  ) {}

  async get(workspaceId: string, prId: string): Promise<PrIntentRecord | null> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const row = await this.repo.getIntent(prId);
    return row ? toIntentDto(row, pull.headSha) : null;
  }

  /** Detect (or re-detect) and store the intent. */
  async detect(
    workspaceId: string,
    pull: PullRow,
    repoRow: RepoRow,
    opts: { diff?: UnifiedDiff; logger?: IntentLogger; onInfo?: (msg: string) => void; correlationId?: string } = {},
  ): Promise<PrIntentRecord> {
    const started = Date.now();
    const diff =
      opts.diff ?? (await loadDiff(this.container, this.repo, workspaceId, pull, repoRow));
    const repoRef = { owner: repoRow.owner, name: repoRow.name };
    const text = `${pull.title}\n${pull.body ?? ''}`;

    const tasks: Task[] = [
      { source: { kind: 'pr_title', ref: 'title', status: 'used' } },
      pull.body?.trim()
        ? {
            source: {
              kind: 'pr_body',
              ref: 'body',
              status: 'used',
              ...(pull.body.length > INTENT_BODY_MAX_CHARS ? { reason: 'truncated' } : {}),
            },
          }
        : { source: { kind: 'pr_body', ref: 'body', status: 'skipped', reason: 'empty' } },
      { source: { kind: 'files', ref: `${diff.files.length} files`, status: 'used' } },
    ];

    let gh: Awaited<ReturnType<Container['github']>> | null = null;
    try {
      gh = await this.container.github();
    } catch (err) {
      if (!(err instanceof ConfigError)) throw err;
    }
    const noGh = 'github_not_configured';

    for (const r of extractIssueRefs(text, repoRef).filter(
      (r) => !(r.owner === repoRef.owner && r.name === repoRef.name && r.number === pull.number),
    )) {
      const source: IntentSource = { kind: 'issue', ref: `${r.owner}/${r.name}#${r.number}`, status: 'used' };
      if (!gh) tasks.push({ source: { ...source, status: 'unavailable', reason: noGh } });
      else {
        const client = gh;
        tasks.push({
          source,
          run: async () => {
            const issue = await client.getIssue({ owner: r.owner, name: r.name }, r.number);
            if (issue.is_pull_request) return { skip: 'is_pull_request' };
            return { text: `Issue #${issue.number}: ${issue.title}\n${issue.body ?? ''}` };
          },
        });
      }
    }

    for (const l of extractDocLinks(text, undefined, repoRef.owner)) {
      const ref = l.type === 'repo-file' ? l.path : redactRef(l.url);
      const source: IntentSource = { kind: 'doc', ref, status: 'used' };
      if (l.type === 'unavailable') {
        tasks.push({ source: { ...source, status: 'unavailable', reason: l.reason } });
      } else if (l.type === 'fetch') {
        tasks.push({
          source,
          failReason: fetchFailed,
          run: async () => {
            const f = await this.container.fetchUrl(l.url, INTENT_DOC_MAX_BYTES);
            return { text: new TextDecoder().decode(f.bytes) };
          },
        });
      } else if (!gh) {
        tasks.push({ source: { ...source, status: 'unavailable', reason: noGh } });
      } else {
        const client = gh;
        const target =
          l.type === 'github-blob'
            ? { repo: { owner: l.owner, name: l.repo }, path: l.path, ref: l.ref }
            : { repo: repoRef, path: l.path, ref: pull.headSha };
        tasks.push({
          source,
          run: async () => ({
            text: await client.getFileText(target.repo, target.path, target.ref, INTENT_DOC_MAX_BYTES),
          }),
        });
      }
    }

    const settled = await Promise.allSettled(tasks.map((t) => t.run?.() ?? Promise.resolve(null)));
    const sources: IntentSource[] = [];
    const texts: { label: string; text: string }[] = [];
    tasks.forEach((t, i) => {
      const s = settled[i]!;
      if (s.status === 'rejected') {
        sources.push({
          ...t.source,
          status: 'unavailable',
          reason: t.failReason ? t.failReason(s.reason) : 'not_found_or_forbidden',
        });
      } else if (s.value && 'skip' in s.value) {
        sources.push({ ...t.source, status: 'skipped', reason: s.value.skip });
      } else {
        const truncated = s.value ? s.value.text.length > MAX_SOURCE_CHARS : false;
        sources.push(truncated ? { ...t.source, reason: 'truncated' } : t.source);
        if (s.value) {
          texts.push({
            label: `${t.source.kind === 'doc' ? 'Plan/spec' : 'Ticket'}: ${t.source.ref}`,
            text: s.value.text,
          });
        }
      }
    });

    const choice = await this.container.featureModel(workspaceId, 'review_intent');
    let result;
    try {
      const llm = await this.container.llm(choice.provider as Provider);
      result = await classifyIntent({
        llm,
        model: choice.model,
        input: {
          title: pull.title,
          body: pull.body,
          sources: texts,
          unavailable: sources
            .filter((x) => x.status === 'unavailable' && (x.kind === 'doc' || x.kind === 'issue'))
            .map((x) => `${x.kind === 'doc' ? 'Plan/spec' : 'Ticket'}: ${x.ref} (${x.reason ?? 'unavailable'})`),
          outline: outlineDiff(diff),
        },
        timeoutMs: INTENT_LLM_TIMEOUT_MS,
        sessionId: `${repoRef.owner}/${repoRef.name}#${pull.number}:intent`,
      });
    } catch (err) {
      if (err instanceof AppError && err.code !== 'external_service_error') throw err;
      throw new AppError('intent_failed', `Intent detection failed: ${(err as Error).message}`, 502);
    }

    // chars/4 heuristic, same as the skills token line.
    const components = result.components.map((c) => ({ ...c, tokens: Math.ceil(c.chars / 4) }));
    opts.logger?.info(
      {
        prId: pull.id,
        correlationId: opts.correlationId,
        call: 'intent_classifier',
        provider: choice.provider,
        model: choice.model,
        components,
        tokensEst: components.reduce((n, c) => n + c.tokens, 0),
        tokensIn: result.tokensIn,
        tokensOut: result.tokensOut,
        costUsd: result.costUsd,
        sources: sources.map((s) => ({ kind: s.kind, ref: s.ref, status: s.status })),
        durationMs: Date.now() - started,
      },
      'intent: classifier call',
    );

    const confidence = deriveConfidence(pull.body, sources);
    const missing = sources.filter((x) => x.status === 'unavailable').map((x) => x.ref);
    opts.onInfo?.(
      `Intent classifier: ${choice.provider}/${choice.model} · ~${components.reduce((n, c) => n + c.tokens, 0)} tokens in · sources: ${
        sources.filter((x) => x.status === 'used').length
      } used${missing.length ? `, unavailable: ${missing.join(', ')}` : ''} · confidence=${confidence}`,
    );
    await this.repo.upsertIntent(pull.id, {
      intent: result.intent,
      headSha: pull.headSha,
      confidence,
      sources,
      provider: choice.provider,
      model: choice.model,
    });
    const row = await this.repo.getIntent(pull.id);
    return toIntentDto(row!, pull.headSha);
  }
}
