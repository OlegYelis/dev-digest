/** Eval module constants. */

/** Per-case deadline (OpenRouter ignores `timeoutMs`, so the executor races it). */
export const EVAL_CASE_TIMEOUT_MS = 120_000;

/** Max length of a generated case-name slug. */
export const EVAL_SLUG_MAX_LENGTH = 60;

/** Dashboard time windows, in days. */
export const TIME_WINDOWS = [7, 30, 90] as const;

/** API error codes. */
export const EVAL_ERROR_CODES = {
  sourceAgentMissing: 'eval_case_source_agent_missing',
  diffUnavailable: 'eval_case_diff_unavailable',
  noCases: 'eval_no_cases',
  tooManyCases: 'eval_too_many_cases',
  skillNoHostAgent: 'eval_skill_no_host_agent',
  skillFlagged: 'eval_skill_flagged',
  runInProgress: 'eval_run_in_progress',
  caseInvalid: 'eval_case_invalid',
  configError: 'config_error',
} as const;

/** Route bodyLimit for case writes: above the 512 KB diff cap so the field-level 400 answers before Fastify's 413. */
export const EVAL_CASE_BODY_LIMIT = 2 * 1024 * 1024;
