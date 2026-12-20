import { z } from 'zod';
import { Verdict, Finding } from './findings.js';
import { EvalRun, EvalCase, EvalOwnerKind, Conformance, Provider, CiFailOn } from './knowledge.js';

/**
 * A4 — Eval / CI / Compose / Conformance API contracts (L06).
 *
 * These EXTEND the barrel; they do not modify existing contract files. The base
 * `EvalRun`, `EvalCase`, `EvalOwnerKind`, `Conformance` live in `knowledge.ts`;
 * here we add the *API-facing* request/response shapes (records persisted in
 * `eval_runs`, `composed_reviews`, `ci_installations`, `ci_runs`,
 * `conformance_checks`) plus the eval-dashboard aggregate.
 */

// ===========================================================================
// Eval — case input + persisted run record + dashboard
// ===========================================================================

/** Hard limits enforced by the eval service (case input + run size). */
export const EVAL_LIMITS = {
  diffBytes: 524288,
  prBodyBytes: 65536,
  expectations: 50,
  casesPerRun: 100,
} as const;

/** Create/update payload for an eval case (id + owner resolved by the route). */
export const EvalCaseInput = z.object({
  owner_kind: EvalOwnerKind,
  owner_id: z.string(),
  name: z.string().min(1),
  input_diff: z.string().default(''),
  input_files: z.unknown().nullish(),
  input_meta: z.unknown().nullish(),
  expected_output: z.unknown(),
  notes: z.string().nullish(),
});
export type EvalCaseInput = z.infer<typeof EvalCaseInput>;

export const EvalExpectationKind = z.enum(['must_find', 'must_not_flag']);
export type EvalExpectationKind = z.infer<typeof EvalExpectationKind>;

/** One labelled expectation of a case: a finding that must (not) be reported. */
export const EvalExpectationItem = z
  .object({
    expectation: EvalExpectationKind,
    file: z.string().min(1),
    start_line: z.number().int().min(1),
    end_line: z.number().int().min(1).optional(),
    severity: z.enum(['CRITICAL', 'WARNING', 'SUGGESTION']).optional(),
    category: z.enum(['bug', 'security', 'perf', 'style', 'test']).optional(),
    title: z.string().optional(),
  })
  .refine((v) => v.end_line === undefined || v.end_line >= v.start_line, {
    message: 'end_line must be >= start_line',
    path: ['end_line'],
  });
export type EvalExpectationItem = z.infer<typeof EvalExpectationItem>;

export const EvalExpectedOutput = z.array(EvalExpectationItem).max(50);
export type EvalExpectedOutput = z.infer<typeof EvalExpectedOutput>;

/** Typed shape of `EvalCase.input_meta`. */
export const EvalCaseMeta = z.object({
  pr_title: z.string().optional(),
  pr_body: z.string().optional(),
  source_finding_id: z.string().optional(),
});
export type EvalCaseMeta = z.infer<typeof EvalCaseMeta>;

export const EvalCaseStatus = z.enum(['passed', 'failed', 'never_run']);
export type EvalCaseStatus = z.infer<typeof EvalCaseStatus>;

/** A case as listed in the studio: base case + revision + last-run summary. */
export const EvalCaseListItem = EvalCase.extend({
  revision: z.number().int(),
  status: EvalCaseStatus,
  expected_count: z.number().int(),
  got_count: z.number().int().nullable(),
  last_result: z
    .object({
      pass: z.boolean(),
      expected_count: z.number().int(),
      got_count: z.number().int(),
      duration_ms: z.number().int().nullable(),
      cost_usd: z.number().nullable(),
    })
    .nullable(),
});
export type EvalCaseListItem = z.infer<typeof EvalCaseListItem>;

/** Prefilled case built from a finding; `existing_case_id` set when one already exists. */
export const EvalCaseDraft = z.object({
  existing_case_id: z.string().nullable(),
  input: EvalCaseInput,
});
export type EvalCaseDraft = z.infer<typeof EvalCaseDraft>;

export const EvalRunScope = z.enum(['full', 'case']);
export type EvalRunScope = z.infer<typeof EvalRunScope>;

export const EvalRunStatus = z.enum(['queued', 'running', 'completed', 'partial', 'failed']);
export type EvalRunStatus = z.infer<typeof EvalRunStatus>;

export const EvalRunStartInput = z.object({ case_id: z.string().uuid().optional() });
export type EvalRunStartInput = z.infer<typeof EvalRunStartInput>;

export const EvalRunStarted = z.object({ run_id: z.string() });
export type EvalRunStarted = z.infer<typeof EvalRunStarted>;

/** A persisted eval run row (one execution of a case), returned by the API. */
export const EvalRunRecord = z.object({
  id: z.string(),
  case_id: z.string(),
  case_name: z.string().nullish(),
  ran_at: z.string(),
  actual_output: z.unknown(),
  pass: z.boolean().nullable(),
  recall: z.number().nullable(),
  precision: z.number().nullable(),
  citation_accuracy: z.number().nullable(),
  duration_ms: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
});
export type EvalRunRecord = z.infer<typeof EvalRunRecord>;

/** Result of running a single case: the metrics (EvalRun) + the persisted row id. */
export const EvalRunResult = z.object({
  run_id: z.string(),
  case_id: z.string(),
  result: EvalRun,
});
export type EvalRunResult = z.infer<typeof EvalRunResult>;

/** One suite run (all cases of an owner, or a single case). */
export const EvalRunSummary = z.object({
  id: z.string(),
  owner_kind: EvalOwnerKind,
  owner_id: z.string(),
  owner_name: z.string(),
  scope: EvalRunScope,
  status: EvalRunStatus,
  error: z.string().nullable(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
  agent_id: z.string().nullable(),
  agent_version: z.number().int(),
  skill_version: z.number().int().nullable(),
  provider: z.string(),
  model: z.string(),
  dataset_version: z.number().int(),
  recall: z.number().nullable(),
  precision: z.number().nullable(),
  citation_accuracy: z.number().nullable(),
  invalid_citations: z.number().int(),
  unlabeled: z.number().int(),
  cases_passed: z.number().int(),
  cases_total: z.number().int(),
  errored: z.number().int(),
  duration_ms: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
});
export type EvalRunSummary = z.infer<typeof EvalRunSummary>;

/** Per-case outcome inside a run detail. */
export const EvalCaseResult = EvalRunRecord.extend({
  status: z.enum(['pending', 'passed', 'failed', 'errored']),
  error: z.string().nullable(),
  expected: z.array(EvalExpectationItem),
  kept: z.array(Finding),
  dropped: z.array(z.object({ finding: Finding, reason: z.string() })),
  matched: z.array(EvalExpectationItem),
  missed: z.array(EvalExpectationItem),
  violated: z.array(EvalExpectationItem),
  unlabeled: z.number().int(),
});
export type EvalCaseResult = z.infer<typeof EvalCaseResult>;

/** The agent config a run executed with (skill bodies are stored, not returned). */
export const EvalConfigSnapshotView = z.object({
  provider: z.string(),
  model: z.string(),
  system_prompt: z.string(),
  strategy: z.string(),
  output_schema: z.unknown().optional(),
  ci_fail_on: z.enum(['never', 'critical', 'warning', 'any']),
  repo_intel: z.boolean(),
  skills: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      version: z.number().int(),
      order: z.number().int(),
      enabled: z.boolean(),
      injected: z.boolean(),
    }),
  ),
});
export type EvalConfigSnapshotView = z.infer<typeof EvalConfigSnapshotView>;

export const EvalRunDetail = EvalRunSummary.extend({
  config: EvalConfigSnapshotView,
  cases: z.array(EvalCaseResult),
});
export type EvalRunDetail = z.infer<typeof EvalRunDetail>;

/** One point on the dashboard trend (per run, chronological). */
export const EvalTrendPoint = z.object({
  run_id: z.string(),
  ran_at: z.string(),
  model: z.string(),
  agent_version: z.number().int(),
  dataset_version: z.number().int(),
  trials: z.number().int(),
  recall: z.number().nullable(),
  precision: z.number().nullable(),
  citation_accuracy: z.number().nullable(),
  pass_rate: z.number().nullable(),
  cost_usd: z.number().nullable(),
});
export type EvalTrendPoint = z.infer<typeof EvalTrendPoint>;

/** Aggregate dashboard for an owner (agent/skill) or the whole workspace. */
export const EvalDashboard = z.object({
  owner_kind: EvalOwnerKind.nullable(),
  owner_id: z.string().nullable(),
  owner_name: z.string(),
  model: z.string(),
  runs_total: z.number().int(),
  dataset_version: z.number().int(),
  cases_total: z.number().int(),
  current: z.object({
    recall: z.number().nullable(),
    precision: z.number().nullable(),
    citation_accuracy: z.number().nullable(),
    traces_passed: z.number().int(),
    traces_total: z.number().int(),
    cost_usd: z.number().nullable(),
  }),
  delta: z.object({
    recall: z.number().nullable(),
    precision: z.number().nullable(),
    citation_accuracy: z.number().nullable(),
  }),
  trend: z.array(EvalTrendPoint),
  recent_runs: z.array(EvalRunSummary),
  alert: z
    .object({
      metric: z.enum(['recall', 'precision', 'citation_accuracy']),
      drop_pts: z.number().int(),
      agent_version: z.number().int(),
    })
    .nullable(),
});
export type EvalDashboard = z.infer<typeof EvalDashboard>;

export const EvalWorkspaceDashboard = z.object({
  agents: z.array(
    z.object({
      agent_id: z.string(),
      name: z.string(),
      model: z.string(),
      enabled: z.boolean(),
      last_run: EvalRunSummary.nullable(),
      recall_trend: z.array(z.number()),
    }),
  ),
  recent_runs: z.array(EvalRunSummary),
});
export type EvalWorkspaceDashboard = z.infer<typeof EvalWorkspaceDashboard>;

export const EvalRunAllResult = z.object({
  started: z.array(z.object({ run_id: z.string(), owner_id: z.string() })),
  skipped: z.array(
    z.object({
      owner_id: z.string(),
      owner_name: z.string(),
      reason: z.enum(['no_cases', 'in_progress', 'no_key', 'not_runnable']),
    }),
  ),
});
export type EvalRunAllResult = z.infer<typeof EvalRunAllResult>;

// ===========================================================================
// Compose Review
// ===========================================================================

export const ComposeReviewInput = z.object({
  /** Finding ids to fold into the draft (optional — body may be hand-written). */
  finding_ids: z.array(z.string()).default([]),
  /** Editable markdown body. If omitted, the server composes one from findings. */
  body: z.string().nullish(),
  verdict: Verdict.default('comment'),
  /** When true, attach selected findings as inline comments (path+line+body). */
  inline_comments: z.boolean().default(false),
});
export type ComposeReviewInput = z.infer<typeof ComposeReviewInput>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type ComposeReviewInputBody = z.input<typeof ComposeReviewInput>;

/** A persisted composed review (mirrors the `composed_reviews` row). */
export const ComposedReview = z.object({
  id: z.string(),
  pr_id: z.string(),
  body: z.string(),
  verdict: Verdict.nullable(),
  posted_at: z.string().nullable(),
  github_review_id: z.string().nullable(),
});
export type ComposedReview = z.infer<typeof ComposedReview>;

/** A preview (no GitHub side-effect) of what would be posted. */
export const ComposeReviewPreview = z.object({
  body: z.string(),
  verdict: Verdict,
  inline_comments: z.array(
    z.object({ path: z.string(), line: z.number().int(), body: z.string() }),
  ),
});
export type ComposeReviewPreview = z.infer<typeof ComposeReviewPreview>;

// ===========================================================================
// Export-to-CI + CI Runs
// ===========================================================================

export const CiTarget = z.enum(['gha', 'circle', 'jenkins', 'cli']);
export type CiTarget = z.infer<typeof CiTarget>;

/** One generated file in the CI bundle (path + editable contents). */
export const CiFile = z.object({
  path: z.string(),
  contents: z.string(),
  editable: z.boolean().default(true),
});
export type CiFile = z.infer<typeof CiFile>;

/**
 * AgentManifest — the agent contract shared by the studio and the CI runner.
 *
 * The studio (`CiService.agentYaml`) WRITES this shape to
 * `.devdigest/agents/<slug>.yaml`; the agent-runner READS it. Keeping one Zod
 * schema for both ends guarantees the formats never drift. `skills` are slugs
 * resolved to `.devdigest/skills/<slug>.md`.
 */
export const AgentManifest = z.object({
  name: z.string().min(1),
  provider: Provider.default('openrouter'),
  model: z.string().min(1),
  system_prompt: z.string(),
  // Tolerate both a missing key and an explicit `null` (YAML `skills:` with no
  // value parses to null, which `.default([])` does NOT catch) — normalize both
  // to an empty array so manifests without skills validate cleanly.
  skills: z
    .array(z.string())
    .nullish()
    .transform((v) => v ?? []),
  strategy: z.enum(['auto', 'single-pass', 'map-reduce']).default('auto'),
  // CI gate policy (see CiFailOn) — when the posted review should BLOCK
  // (REQUEST_CHANGES + fail the check) vs just comment. Default: block on critical.
  ci_fail_on: CiFailOn.default('critical'),
});
export type AgentManifest = z.infer<typeof AgentManifest>;
/** Caller-facing input type — `.default()` fields stay optional. */
export type AgentManifestInput = z.input<typeof AgentManifest>;

/** Request body for `POST /agents/:id/export-ci`. */
export const CiExportInput = z.object({
  repo: z.string().min(1), // "owner/name"
  target: CiTarget.default('gha'),
  /** "open_pr" opens a PR with the files; "files" just returns/persists them. */
  action: z.enum(['open_pr', 'files']).default('open_pr'),
  post_as: z.enum(['github_review', 'pr_comment', 'none']).default('github_review'),
  triggers: z.array(z.string()).default(['opened', 'synchronize', 'reopened']),
  base: z.string().default('main'),
});
export type CiExportInput = z.infer<typeof CiExportInput>;
/** Caller-facing input type — `.default()` fields stay optional (web hooks). */
export type CiExportInputBody = z.input<typeof CiExportInput>;

/** A persisted CI installation (mirrors `ci_installations`). */
export const CiInstallation = z.object({
  id: z.string(),
  agent_id: z.string(),
  repo: z.string(),
  target_type: CiTarget,
  installed_at: z.string(),
});
export type CiInstallation = z.infer<typeof CiInstallation>;

/** Response of `POST /agents/:id/export-ci`. */
export const CiExport = z.object({
  installation: CiInstallation,
  files: z.array(CiFile),
  pr_url: z.string().nullable(),
});
export type CiExport = z.infer<typeof CiExport>;

export const CiRunStatus = z.enum(['succeeded', 'failed', 'no_findings', 'running']);
export type CiRunStatus = z.infer<typeof CiRunStatus>;

/** A CI run row (mirrors `ci_runs`) — ingested from GitHub Actions artifacts. */
export const CiRun = z.object({
  id: z.string(),
  ci_installation_id: z.string().nullable(),
  pr_number: z.number().int().nullable(),
  ran_at: z.string().nullable(),
  status: z.string().nullable(),
  findings_count: z.number().int().nullable(),
  cost_usd: z.number().nullable(),
  github_url: z.string().nullable(),
  source: z.string().nullable(),
  agent: z.string().nullish(),
  duration_s: z.number().nullish(),
});
export type CiRun = z.infer<typeof CiRun>;

/**
 * The artifact shape uploaded by the CI action (`devdigest-result.json`).
 * Ingested back on refresh to populate `ci_runs` (L06).
 */
export const CiResultArtifact = z.object({
  findings_count: z.number().int(),
  critical: z.number().int().nullish(),
  warning: z.number().int().nullish(),
  suggestion: z.number().int().nullish(),
  cost_usd: z.number().nullable(),
  duration_ms: z.number().int().nullish(),
  agent: z.string(),
  version: z.string().nullish(),
  pr_number: z.number().int().nullish(),
});
export type CiResultArtifact = z.infer<typeof CiResultArtifact>;

// ===========================================================================
// Conformance (PRD ↔ PR) — API record (the analysis shape is `Conformance`)
// ===========================================================================

/** Request body for `POST /pulls/:id/conformance`. */
export const ConformanceInput = z.object({
  /** Spec path/id to compare against; if omitted, the first available spec. */
  spec: z.string().nullish(),
  provider: z.enum(['openai', 'anthropic', 'openrouter']).nullish(),
  model: z.string().nullish(),
});
export type ConformanceInput = z.infer<typeof ConformanceInput>;

/** A persisted conformance check (mirrors `conformance_checks` + the report). */
export const ConformanceReport = z.object({
  id: z.string(),
  pr_id: z.string(),
  report: Conformance,
});
export type ConformanceReport = z.infer<typeof ConformanceReport>;

// ===========================================================================
// Hooks (Secret-Leak + Phantom-API detectors) — emit grounding-exempt findings
// ===========================================================================

export const HookKind = z.enum(['secret_leak', 'phantom']);
export type HookKind = z.infer<typeof HookKind>;

/** Result of running the built-in detectors over a PR. */
export const HookScanResult = z.object({
  pr_id: z.string(),
  review_id: z.string().nullable(),
  findings: z.array(Finding),
});
export type HookScanResult = z.infer<typeof HookScanResult>;
