import { z } from 'zod';

/**
 * Conformance, Onboarding, Eval, Memory, Conventions, Skills,
 * Agents and their DTOs.
 */

// ---- Conformance ----
export const ConformanceStatus = z.enum(['implemented', 'missing', 'out_of_scope']);
export type ConformanceStatus = z.infer<typeof ConformanceStatus>;

export const ConformanceItem = z.object({
  requirement: z.string(),
  status: ConformanceStatus,
  evidence_file: z.string().nullish(),
  notes: z.string().nullish(),
});
export type ConformanceItem = z.infer<typeof ConformanceItem>;

export const Conformance = z.object({
  spec_id: z.string(),
  spec_title: z.string(),
  items: z.array(ConformanceItem),
  completeness_pct: z.number().min(0).max(100),
});
export type Conformance = z.infer<typeof Conformance>;

// ---- Onboarding ----
export const OnboardingSectionKind = z.enum([
  'architecture',
  'critical_paths',
  'local_run',
  'reading_path',
  'first_tasks',
]);
export type OnboardingSectionKind = z.infer<typeof OnboardingSectionKind>;

export const OnboardingLink = z.object({
  label: z.string(),
  path: z.string(),
});
export type OnboardingLink = z.infer<typeof OnboardingLink>;

export const OnboardingFile = z.object({
  path: z.string(),
  note: z.string().nullable(), // critical_paths: description · reading_path: reason
  percentile: z.number().nullable(), // reading_path only
  importers: z.number().int().nullable(), // reading_path only
});
export type OnboardingFile = z.infer<typeof OnboardingFile>;

export const OnboardingSection = z.object({
  kind: z.string(),
  title: z.string(),
  body: z.string(), // markdown
  diagram: z.string().nullish(), // mermaid
  links: z.array(OnboardingLink),
  files: z.array(OnboardingFile).default([]),
  commands: z.array(z.string()).default([]),
  unavailable: z.string().nullish(), // index reason for graph sections
});
export type OnboardingSection = z.infer<typeof OnboardingSection>;

export const OnboardingStatus = z.enum(['full', 'partial', 'skeleton']);
export type OnboardingStatus = z.infer<typeof OnboardingStatus>;

export const OnboardingSkeletonReason = z.enum(['index_unavailable', 'no_api_key', 'llm_failed']);
export type OnboardingSkeletonReason = z.infer<typeof OnboardingSkeletonReason>;

export const Onboarding = z.object({
  sections: z.array(OnboardingSection),
  status: OnboardingStatus,
  reason: OnboardingSkeletonReason.nullable(),
  index_reason: z.string().nullable(),
  files_indexed: z.number().int(),
  files_skipped: z.number().int(),
  index_sha: z.string().nullable(), // null when never indexed
  hotness_available: z.boolean(),
  generated_at: z.string(),
});
export type Onboarding = z.infer<typeof Onboarding>;

// ---- Eval ----
export const EvalPerTrace = z.object({
  name: z.string(),
  pass: z.boolean(),
  expected: z.unknown(),
  actual: z.unknown(),
});
export type EvalPerTrace = z.infer<typeof EvalPerTrace>;

export const EvalRun = z.object({
  recall: z.number().min(0).max(1),
  precision: z.number().min(0).max(1),
  citation_accuracy: z.number().min(0).max(1),
  traces_passed: z.number().int(),
  traces_total: z.number().int(),
  duration_ms: z.number().int(),
  cost_usd: z.number().nullable(),
  per_trace: z.array(EvalPerTrace),
});
export type EvalRun = z.infer<typeof EvalRun>;

export const EvalOwnerKind = z.enum(['skill', 'agent']);
export type EvalOwnerKind = z.infer<typeof EvalOwnerKind>;

export const EvalCase = z.object({
  id: z.string(),
  owner_kind: EvalOwnerKind,
  owner_id: z.string(),
  name: z.string(),
  input_diff: z.string(),
  input_files: z.unknown(),
  input_meta: z.unknown(),
  expected_output: z.unknown(),
  notes: z.string().nullish(),
});
export type EvalCase = z.infer<typeof EvalCase>;

// ---- Memory ----
export const MemoryScope = z.enum(['repo', 'global', 'team']);
export type MemoryScope = z.infer<typeof MemoryScope>;

export const MemoryKind = z.enum([
  'decision',
  'convention',
  'preference',
  'fact',
  'learning',
]);
export type MemoryKind = z.infer<typeof MemoryKind>;

export const MemorySource = z.object({
  pr: z.number().int().nullish(),
  context: z.string(),
});
export type MemorySource = z.infer<typeof MemorySource>;

export const MemoryItem = z.object({
  content: z.string(),
  scope: MemoryScope,
  kind: MemoryKind,
  confidence: z.number().min(0).max(1),
  sources: z.array(MemorySource),
});
export type MemoryItem = z.infer<typeof MemoryItem>;

// ---- Skills ----
export const SkillType = z.enum(['rubric', 'convention', 'security', 'custom']);
export type SkillType = z.infer<typeof SkillType>;

export const SkillSource = z.enum(['manual', 'imported', 'imported_url', 'extracted', 'community']);
export type SkillSource = z.infer<typeof SkillSource>;

export const Skill = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  type: SkillType,
  source: SkillSource,
  body: z.string(),
  enabled: z.boolean(),
  version: z.number().int(),
  evidence_files: z.array(z.string()).nullish(),
  /** Agents currently linked to this skill, sorted by name. */
  agents: z.array(z.object({ id: z.string(), name: z.string() })).default([]),
  /** Last-30d share of linked agents' runs that had this skill injected; null = no runs. */
  pull_rate: z.number().nullish(),
  /** Last-30d accepted / (accepted + dismissed) over findings from runs with this skill. */
  accept_rate: z.number().nullish(),
  /** Prompt-injection rules the name/description/body trip (static scan); [] = clean.
      A flagged skill is never injected into a review prompt, even when enabled. */
  injection: z.array(z.string()).default([]),
});
export type Skill = z.infer<typeof Skill>;

/** Immutable body snapshot (Versions tab). Newest first from the API. */
export const SkillVersion = z.object({
  version: z.number().int(),
  body: z.string(),
  message: z.string().nullable(),
  created_at: z.string(),
});
export type SkillVersion = z.infer<typeof SkillVersion>;

/** Per-skill stats over the last 30 days. Findings are attributed by co-occurrence:
    a finding counts if the skill was in the prompt of the run that produced it. */
export const SkillStats = z.object({
  used_by: z.array(z.object({ id: z.string(), name: z.string() })),
  runs_30d: z.number().int(),
  pull_rate: z.number().nullable(),
  findings_30d: z.number().int(),
  accept_rate: z.number().nullable(),
  by_category: z.array(z.object({ category: z.string(), count: z.number().int() })),
});
export type SkillStats = z.infer<typeof SkillStats>;

/** Result of parsing an uploaded .md / .zip — nothing is stored until the user confirms. */
export const SkillImportPreview = z.object({
  name: z.string(),
  description: z.string(),
  type: SkillType,
  body: z.string(),
  /** Archive entries that were NOT imported (never extracted, never executed). */
  ignored_files: z.array(z.string()),
  /** Prompt-injection rules the parsed skill trips; [] = clean. */
  injection: z.array(z.string()).default([]),
});
export type SkillImportPreview = z.infer<typeof SkillImportPreview>;

export const CommunitySkill = z.object({
  name: z.string(),
  repo: z.string(),
  stars: z.number().int(),
  lang: z.string(),
  desc: z.string(),
});
export type CommunitySkill = z.infer<typeof CommunitySkill>;

// ---- Conventions ----
export const ConventionCandidate = z.object({
  id: z.string(),
  rule: z.string(),
  evidence_path: z.string(),
  evidence_snippet: z.string(),
  confidence: z.number().min(0).max(1),
  accepted: z.boolean(),
});
export type ConventionCandidate = z.infer<typeof ConventionCandidate>;

/** Stages of a background scan, in order (progress = step / total). */
export const ConventionScanStage = z.enum(['selecting', 'reading', 'extracting', 'saving']);
export type ConventionScanStage = z.infer<typeof ConventionScanStage>;

/** A repo's current extraction: candidates + how many files the last scan read and when,
    plus the state of a background (re-)scan — the client polls while `running`. */
export const ConventionScan = z.object({
  candidates: z.array(ConventionCandidate),
  sample_files: z.number().int(),
  scanned_at: z.string().nullable(),
  status: z.enum(['idle', 'running', 'failed']),
  progress: z
    .object({ stage: ConventionScanStage, step: z.number().int(), total: z.number().int() })
    .nullable(),
  error: z.string().nullable(),
});
export type ConventionScan = z.infer<typeof ConventionScan>;

// ---- Agents ----
// 'openrouter' routes through the OpenAI-compatible API (OpenAIProvider with a
// custom baseURL) — used by the CI runner for cheap models (DeepSeek/GLM/MiniMax).
export const Provider = z.enum(['openai', 'anthropic', 'openrouter']);
export type Provider = z.infer<typeof Provider>;

// Review execution strategy (matches @devdigest/reviewer-core's ReviewStrategy):
//  - single-pass: send the WHOLE diff in ONE model call (default)
//  - map-reduce:  one model call PER changed file (for very large diffs)
//  - auto:        single-pass, switching to map-reduce when the diff is large
export const ReviewStrategy = z.enum(['single-pass', 'map-reduce', 'auto']);
export type ReviewStrategy = z.infer<typeof ReviewStrategy>;

// CI gate policy — when a review should BLOCK (REQUEST_CHANGES + fail the check)
// vs just comment. Deterministic from finding severities, NOT the model's verdict:
//  - never:    never block, always comment (advisory only)
//  - critical: block iff >=1 CRITICAL finding (default)
//  - warning:  block iff >=1 WARNING or CRITICAL finding
//  - any:      block iff >=1 finding of any severity
export const CiFailOn = z.enum(['never', 'critical', 'warning', 'any']);
export type CiFailOn = z.infer<typeof CiFailOn>;

export const Agent = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  provider: Provider,
  model: z.string(),
  system_prompt: z.string(),
  output_schema: z.unknown().nullish(),
  enabled: z.boolean(),
  version: z.number().int(),
  strategy: ReviewStrategy.default('single-pass'),
  ci_fail_on: CiFailOn.default('critical'),
  // Inject repo-intel context (repo skeleton + callers + rank note) into this
  // agent's review prompt. Default on; gated again by the global flag.
  repo_intel: z.boolean().default(true),
});
export type Agent = z.infer<typeof Agent>;

export const AgentSkillLink = z.object({
  agent_id: z.string(),
  skill_id: z.string(),
  order: z.number().int(),
  /** Unchecked links keep their position in the agent's list but are not injected. */
  enabled: z.boolean().default(true),
});
export type AgentSkillLink = z.infer<typeof AgentSkillLink>;

// The immutable config snapshot captured in `agent_versions` whenever an agent's
// config changes (everything but `enabled`). Mirrors the shape written by the
// agents repository — provider/model/prompt/output_schema/strategy/gate/repo_intel
// plus the ordered skill ids linked at snapshot time. Used for reproducibility
// (eval replays a past version) and for surfacing an agent's edit history.
export const AgentVersionConfig = z.object({
  provider: Provider,
  model: z.string(),
  system_prompt: z.string(),
  output_schema: z.unknown().nullish(),
  strategy: ReviewStrategy,
  ci_fail_on: CiFailOn,
  repo_intel: z.boolean(),
  skills: z.array(z.string()),
});
export type AgentVersionConfig = z.infer<typeof AgentVersionConfig>;

export const AgentVersion = z.object({
  agent_id: z.string(),
  version: z.number().int(),
  config: AgentVersionConfig,
  created_at: z.string(),
});
export type AgentVersion = z.infer<typeof AgentVersion>;
