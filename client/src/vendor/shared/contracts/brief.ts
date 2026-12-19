import { z } from 'zod';

/**
 * PR Brief building blocks: Intent, Blast radius, Risks, PR History,
 * Smart Diff. Composed into PrBrief.
 */

// ---- Intent ----
export const RiskAreaKind = z.enum(['security', 'dependency', 'performance', 'data', 'other']);
export type RiskAreaKind = z.infer<typeof RiskAreaKind>;

export const RiskArea = z.object({ label: z.string(), kind: RiskAreaKind });
export type RiskArea = z.infer<typeof RiskArea>;

// Also the LLM structured output of the intent classifier (schemaName 'Intent').
export const Intent = z.object({
  intent: z.string(),
  in_scope: z.array(z.string()),
  out_of_scope: z.array(z.string()),
  risk_areas: z.array(RiskArea),
});
export type Intent = z.infer<typeof Intent>;

// ---- Blast radius ----
export const ChangedSymbol = z.object({
  name: z.string(),
  file: z.string(),
  kind: z.string(),
});
export type ChangedSymbol = z.infer<typeof ChangedSymbol>;

export const BlastCaller = z.object({
  name: z.string(),
  file: z.string(),
  line: z.number().int(),
  /** Endpoints declared in this caller's file (non-degraded index only; graph edges). */
  endpoints: z.array(z.string()).optional(),
  /** Crons declared in this caller's file (non-degraded index only; graph edges). */
  crons: z.array(z.string()).optional(),
});
export type BlastCaller = z.infer<typeof BlastCaller>;

export const DownstreamImpact = z.object({
  symbol: z.string(),
  callers: z.array(BlastCaller),
  endpoints_affected: z.array(z.string()),
  crons_affected: z.array(z.string()),
});
export type DownstreamImpact = z.infer<typeof DownstreamImpact>;

export const BlastDegradedReason = z.enum([
  'flag_off',
  'index_failed',
  'index_partial',
  'repo_too_large',
  'no_data',
]);
export type BlastDegradedReason = z.infer<typeof BlastDegradedReason>;

export const BlastStats = z.object({
  symbols: z.number().int().nonnegative(),
  callers: z.number().int().nonnegative(),
  endpoints: z.number().int().nonnegative(),
  crons: z.number().int().nonnegative(),
});
export type BlastStats = z.infer<typeof BlastStats>;

export const BlastRadius = z.object({
  changed_symbols: z.array(ChangedSymbol),
  downstream: z.array(DownstreamImpact),
  summary: z.string(),
  stats: BlastStats,
  /** Set when repo-intel answered from a partial/fallback index. */
  degraded: z.boolean().optional(),
  reason: BlastDegradedReason.optional(),
  /** Commit the repo index was built from; caller lines refer to it (links use it over head_sha). */
  index_sha: z.string().regex(/^[0-9a-f]{7,64}$/).optional(),
});
export type BlastRadius = z.infer<typeof BlastRadius>;

// ---- Risks ----
export const RiskSeverity = z.enum(['high', 'medium', 'low']);
export type RiskSeverity = z.infer<typeof RiskSeverity>;

export const Risk = z.object({
  kind: z.string(),
  title: z.string(),
  explanation: z.string(),
  severity: RiskSeverity,
  file_refs: z.array(z.string()),
});
export type Risk = z.infer<typeof Risk>;

export const Risks = z.object({
  risks: z.array(Risk),
});
export type Risks = z.infer<typeof Risks>;

// ---- PR History ----
export const PrHistoryItem = z.object({
  pr_number: z.number().int(),
  title: z.string(),
  merged_at: z.string(),
  author: z.string(),
  files_overlap: z.array(z.string()),
  notes: z.string(),
});
export type PrHistoryItem = z.infer<typeof PrHistoryItem>;

export const PrHistory = z.object({
  history: z.array(PrHistoryItem),
});
export type PrHistory = z.infer<typeof PrHistory>;

// ---- Smart Diff ----
export const SmartDiffRole = z.enum(['core', 'tests', 'wiring', 'docs', 'boilerplate']);
export type SmartDiffRole = z.infer<typeof SmartDiffRole>;

export const SmartDiffFile = z.object({
  path: z.string(),
  pseudocode_summary: z.string().nullish(),
  additions: z.number().int(),
  deletions: z.number().int(),
  finding_lines: z.array(z.number().int()),
});
export type SmartDiffFile = z.infer<typeof SmartDiffFile>;

export const SmartDiffGroup = z.object({
  role: SmartDiffRole,
  files: z.array(SmartDiffFile),
});
export type SmartDiffGroup = z.infer<typeof SmartDiffGroup>;

export const ProposedSplit = z.object({
  name: z.string(),
  files: z.array(z.string()),
});
export type ProposedSplit = z.infer<typeof ProposedSplit>;

export const SmartDiff = z.object({
  groups: z.array(SmartDiffGroup),
  split_suggestion: z.object({
    too_big: z.boolean(),
    total_lines: z.number().int(),
    proposed_splits: z.array(ProposedSplit),
  }),
});
export type SmartDiff = z.infer<typeof SmartDiff>;

// ---- Composed PR Brief (pr_brief.json) ----
export const ReviewFocusItem = z.object({
  file: z.string().min(1),
  line: z.number().int().positive(),
  reason: z.string().trim().min(1).max(200),
});
export type ReviewFocusItem = z.infer<typeof ReviewFocusItem>;

export const BriefMissingInput = z.object({
  input: z.enum(['intent', 'blast', 'issue', 'doc']),
  ref: z.string().optional(),
  /** Free string so the server can add reasons without a contract change. */
  reason: z.string(),
});
export type BriefMissingInput = z.infer<typeof BriefMissingInput>;

export const PrBrief = z.object({
  summary: z.string().trim().min(1).max(800),
  risks: Risks,
  review_focus: z.array(ReviewFocusItem),
  intent: Intent.optional(),
  blast: BlastRadius.optional(),
  history: PrHistory.optional(),
});
export type PrBrief = z.infer<typeof PrBrief>;

/** pr_brief.json shape. */
export const PrBriefStored = PrBrief.extend({
  head_sha: z.string(),
  generated_at: z.string(),
  provider: z.string(),
  model: z.string(),
  missing: z.array(BriefMissingInput),
});
export type PrBriefStored = z.infer<typeof PrBriefStored>;

/** GET/POST /pulls/:id/brief response (GET may return null). */
export const PrBriefRecord = PrBriefStored.extend({
  pr_id: z.string(),
  stale: z.boolean(),
});
export type PrBriefRecord = z.infer<typeof PrBriefRecord>;
