import { z } from 'zod';
import {
  EVAL_LIMITS,
  EvalExpectationItem,
  type EvalCase,
  type EvalCaseInput,
  type EvalCaseListItem,
  type EvalCaseResult,
  type EvalConfigSnapshotView,
  type EvalDashboard,
  type EvalRunSummary,
  type EvalTrendPoint,
} from '@devdigest/shared';
import { parseUnifiedDiff } from '../../platform/review.js';
import { EVAL_SLUG_MAX_LENGTH } from './constants.js';

/** Pure helpers of the eval service: validation, drafts, snapshots and DTO mapping. No I/O. */

const bytes = (s: string) => new TextEncoder().encode(s).length;

/** Longest prefix of `s` that fits in `max` UTF-8 bytes. */
export function truncateBytes(s: string, max: number): string {
  let out = s;
  while (bytes(out) > max) out = out.slice(0, Math.max(0, Math.floor(out.length * 0.9) - 1));
  return out;
}

// ------------------------------------------------------------ validation (AC-12, AC-13, NFR-3)

export type CaseMeta = { pr_title?: string; pr_body?: string; source_finding_id?: string };
export type ValidCase = {
  name: string;
  diff: string;
  meta: CaseMeta | null;
  items: EvalExpectationItem[];
  files: unknown;
  notes: string | null;
};
export type Invalid = { ok: false; field: string; message: string };
const bad = (field: string, message: string): Invalid => ({ ok: false, field, message });

const MetaSchema = z.object({
  pr_title: z.string().optional(),
  pr_body: z.string().optional(),
  source_finding_id: z.string().uuid().optional(),
});

/** Validate and normalize a case payload (a missing `end_line` becomes `start_line`). */
export function validateCaseInput(
  input: Pick<EvalCaseInput, 'name' | 'input_diff' | 'input_files' | 'input_meta' | 'expected_output' | 'notes'>,
): ({ ok: true } & ValidCase) | Invalid {
  const name = (input.name ?? '').trim();
  if (!name) return bad('name', 'Name is required');

  const diff = input.input_diff ?? '';
  if (bytes(diff) > EVAL_LIMITS.diffBytes) return bad('input_diff', 'Diff is too large');
  const parsed = parseUnifiedDiff(diff);
  if (parsed.files.length === 0) return bad('input_diff', 'Diff has no files');

  let meta: CaseMeta | null = null;
  if (input.input_meta != null) {
    const m = MetaSchema.safeParse(input.input_meta);
    if (!m.success) {
      const key = m.error.issues[0]?.path[0];
      return bad(`input_meta${key !== undefined ? `.${String(key)}` : ''}`, 'Invalid PR meta');
    }
    if (m.data.pr_body !== undefined && bytes(m.data.pr_body) > EVAL_LIMITS.prBodyBytes) {
      return bad('input_meta.pr_body', 'PR body is too large');
    }
    meta = m.data;
  }

  const raw = input.expected_output;
  if (!Array.isArray(raw)) return bad('expected_output', 'Expected output must be an array');
  if (raw.length > EVAL_LIMITS.expectations) return bad('expected_output', 'Too many expectations');
  const paths = new Set(parsed.files.map((f) => f.path));
  const items: EvalExpectationItem[] = [];
  for (const [i, r] of raw.entries()) {
    const p = EvalExpectationItem.safeParse(r);
    if (!p.success) {
      const issue = p.error.issues[0];
      return bad(`expected_output[${i}].${issue?.path.join('.') || 'item'}`, issue?.message ?? 'Invalid item');
    }
    if (p.data.expectation === 'must_find' && !paths.has(p.data.file)) {
      return bad(`expected_output[${i}].file`, 'File is not in the diff');
    }
    items.push({ ...p.data, end_line: p.data.end_line ?? p.data.start_line });
  }
  return { ok: true, name, diff, meta, items, files: input.input_files ?? null, notes: input.notes ?? null };
}

// ------------------------------------------------------------ drafts (AC-2, AC-3)

/** Lowercase kebab slug of a PR/finding title. */
export function slugFromTitle(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, EVAL_SLUG_MAX_LENGTH)
    .replace(/-+$/, '');
  return slug || 'eval-case';
}

const SEVERITIES = ['CRITICAL', 'WARNING', 'SUGGESTION'] as const;
const CATEGORIES = ['bug', 'security', 'perf', 'style', 'test'] as const;
const pick = <T extends string>(set: readonly T[], v: string): T | undefined =>
  (set as readonly string[]).includes(v) ? (v as T) : undefined;

export type DraftSource = {
  finding: {
    id: string;
    file: string;
    startLine: number;
    endLine: number;
    severity: string;
    category: string;
    title: string;
    dismissedAt: Date | null;
  };
  agentId: string;
  pr: { title: string; body: string | null };
};

/** One-file unified diff text in the `diffFromPrFiles` format. */
export const singleFileDiff = (path: string, patch: string) =>
  [`diff --git a/${path} b/${path}`, `--- a/${path}`, `+++ b/${path}`, patch].join('\n');

/** Prefilled case for a finding: dismissed → `must_not_flag`, otherwise `must_find`. */
export function buildDraft(src: DraftSource, patch: string): EvalCaseInput {
  const f = src.finding;
  return {
    owner_kind: 'agent',
    owner_id: src.agentId,
    name: slugFromTitle(f.title),
    input_diff: singleFileDiff(f.file, patch),
    input_files: null,
    input_meta: {
      pr_title: src.pr.title,
      pr_body: truncateBytes(src.pr.body ?? '', EVAL_LIMITS.prBodyBytes),
      source_finding_id: f.id,
    },
    expected_output: [
      {
        expectation: f.dismissedAt ? 'must_not_flag' : 'must_find',
        file: f.file,
        start_line: f.startLine,
        end_line: f.endLine,
        severity: pick(SEVERITIES, f.severity),
        category: pick(CATEGORIES, f.category),
        title: f.title,
      },
    ],
    notes: null,
  };
}

// ------------------------------------------------------------ scoring deltas / banner

type Metrics = {
  recall: number | null;
  precision: number | null;
  citation_accuracy: number | null;
};

/** Signed delta in whole points; null when either side has no value. */
export function deltaPts(cur: number | null, prev: number | null): number | null {
  return cur === null || prev === null ? null : Math.round((cur - prev) * 100);
}

const METRICS = ['recall', 'precision', 'citation_accuracy'] as const;

/** Q-12: on the same dataset version, any drop of >= 1 pt; the largest drop wins. */
export function regressionAlert(
  latest: (Metrics & { dataset_version: number; agent_version: number }) | undefined,
  previous: (Metrics & { dataset_version: number }) | undefined,
): EvalDashboard['alert'] {
  if (!latest || !previous || latest.dataset_version !== previous.dataset_version) return null;
  let best: EvalDashboard['alert'] = null;
  for (const metric of METRICS) {
    const d = deltaPts(latest[metric], previous[metric]);
    if (d !== null && -d >= 1 && (!best || -d > best.drop_pts)) {
      best = { metric, drop_pts: -d, agent_version: latest.agent_version };
    }
  }
  return best;
}

// ------------------------------------------------------------ config snapshot (A-2)

export type SnapshotAgent = {
  provider: string;
  model: string;
  systemPrompt: string;
  strategy: string;
  outputSchema: unknown;
  ciFailOn: string;
  repoIntel: boolean;
};
export type SnapshotLink = {
  order: number;
  enabled: boolean;
  skill: { id: string; name: string; description: string; body: string; version: number };
};

/** Records every link in order; `body` (the prompt block text) only for injected skills. */
export function configSnapshot(agent: SnapshotAgent, links: SnapshotLink[], injectedIds: Set<string>) {
  return {
    provider: agent.provider,
    model: agent.model,
    system_prompt: agent.systemPrompt,
    strategy: agent.strategy,
    output_schema: agent.outputSchema ?? undefined,
    ci_fail_on: agent.ciFailOn,
    repo_intel: agent.repoIntel,
    skills: links.map((l) => {
      const injected = injectedIds.has(l.skill.id);
      return {
        id: l.skill.id,
        name: l.skill.name,
        version: l.skill.version,
        order: l.order,
        enabled: l.enabled,
        injected,
        ...(injected ? { body: `${l.skill.description}\n\n${l.skill.body}` } : {}),
      };
    }),
  };
}

// ------------------------------------------------------------ DTO mapping

type CaseRowLike = {
  id: string;
  ownerKind: 'skill' | 'agent';
  ownerId: string;
  name: string;
  inputDiff: string | null;
  inputFiles: unknown;
  inputMeta: unknown;
  expectedOutput: unknown;
  notes: string | null;
  revision: number;
};

export function toCaseDto(c: CaseRowLike): EvalCase {
  return {
    id: c.id,
    owner_kind: c.ownerKind,
    owner_id: c.ownerId,
    name: c.name,
    input_diff: c.inputDiff ?? '',
    input_files: c.inputFiles,
    input_meta: c.inputMeta,
    expected_output: c.expectedOutput,
    notes: c.notes,
  };
}

const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);

export function toCaseListItem(
  c: CaseRowLike,
  status: EvalCaseListItem['status'],
  last: { pass: boolean | null; keptCount: number | null; durationMs: number | null; costUsd: number | null } | null,
): EvalCaseListItem {
  // AC-8: only must_find items count as "expected" findings.
  const expected_count = arr<{ expectation?: string }>(c.expectedOutput).filter((e) => e?.expectation !== 'must_not_flag').length;
  return {
    ...toCaseDto(c),
    revision: c.revision,
    status,
    expected_count,
    got_count: last?.keptCount ?? null,
    last_result: last
      ? {
          pass: !!last.pass,
          expected_count,
          got_count: last.keptCount ?? 0,
          duration_ms: last.durationMs,
          cost_usd: last.costUsd,
        }
      : null,
  };
}

type RunRowLike = {
  id: string;
  ownerKind: 'skill' | 'agent';
  ownerId: string;
  scope: 'full' | 'case';
  status: EvalRunSummary['status'];
  error: string | null;
  startedAt: Date;
  finishedAt: Date | null;
  agentId: string | null;
  agentVersion: number;
  skillVersion: number | null;
  provider: string;
  model: string;
  datasetVersion: number;
  recall: number | null;
  precision: number | null;
  citationAccuracy: number | null;
  invalidCitations: number;
  unlabeled: number;
  casesPassed: number;
  casesTotal: number;
  errored: number;
  durationMs: number | null;
  costUsd: number | null;
};

export function toSummaryDto(run: RunRowLike, ownerName: string): EvalRunSummary {
  return {
    id: run.id,
    owner_kind: run.ownerKind,
    owner_id: run.ownerId,
    owner_name: ownerName,
    scope: run.scope,
    status: run.status,
    error: run.error,
    started_at: run.startedAt.toISOString(),
    finished_at: run.finishedAt?.toISOString() ?? null,
    agent_id: run.agentId,
    agent_version: run.agentVersion,
    skill_version: run.skillVersion,
    provider: run.provider,
    model: run.model,
    dataset_version: run.datasetVersion,
    recall: run.recall,
    precision: run.precision,
    citation_accuracy: run.citationAccuracy,
    invalid_citations: run.invalidCitations,
    unlabeled: run.unlabeled,
    cases_passed: run.casesPassed,
    cases_total: run.casesTotal,
    errored: run.errored,
    duration_ms: run.durationMs,
    cost_usd: run.costUsd,
  };
}

/** Stored snapshot → API view (skill bodies are stored, never returned). */
export function toConfigView(stored: unknown): EvalConfigSnapshotView {
  const s = stored as EvalConfigSnapshotView & { skills: Array<EvalConfigSnapshotView['skills'][number] & { body?: string }> };
  return {
    provider: s.provider,
    model: s.model,
    system_prompt: s.system_prompt,
    strategy: s.strategy,
    ...(s.output_schema !== undefined ? { output_schema: s.output_schema } : {}),
    ci_fail_on: s.ci_fail_on,
    repo_intel: s.repo_intel,
    skills: (s.skills ?? []).map(({ id, name, version, order, enabled, injected }) => ({
      id,
      name,
      version,
      order,
      enabled,
      injected,
    })),
  };
}

type CaseRunRowLike = {
  id: string;
  caseId: string | null;
  caseName: string;
  ranAt: Date;
  actualOutput: unknown;
  pass: boolean | null;
  recall: number | null;
  precision: number | null;
  citationAccuracy: number | null;
  durationMs: number | null;
  costUsd: number | null;
  status: EvalCaseResult['status'];
  error: string | null;
  expectedOutput: unknown;
  unlabeled: number | null;
};

/** `case_id` is '' when the case was deleted after the run (the snapshot row is kept). */
export function toCaseResult(r: CaseRunRowLike): EvalCaseResult {
  const a = (r.actualOutput ?? {}) as Record<string, unknown>;
  return {
    id: r.id,
    case_id: r.caseId ?? '',
    case_name: r.caseName,
    ran_at: r.ranAt.toISOString(),
    actual_output: r.actualOutput,
    pass: r.pass,
    recall: r.recall,
    precision: r.precision,
    citation_accuracy: r.citationAccuracy,
    duration_ms: r.durationMs,
    cost_usd: r.costUsd,
    status: r.status,
    error: r.error,
    expected: arr(r.expectedOutput),
    kept: arr(a.kept),
    dropped: arr(a.dropped),
    matched: arr(a.matched),
    missed: arr(a.missed),
    violated: arr(a.violated),
    unlabeled: r.unlabeled ?? 0,
  };
}

export function toTrendPoint(s: EvalRunSummary): EvalTrendPoint {
  return {
    run_id: s.id,
    ran_at: s.started_at,
    model: s.model,
    agent_version: s.agent_version,
    dataset_version: s.dataset_version,
    trials: s.cases_total,
    recall: s.recall,
    precision: s.precision,
    citation_accuracy: s.citation_accuracy,
    pass_rate: s.cases_total > 0 ? s.cases_passed / s.cases_total : null,
    cost_usd: s.cost_usd,
  };
}
