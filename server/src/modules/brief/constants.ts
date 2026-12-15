import { z } from 'zod';
import { RiskSeverity } from '@devdigest/shared';
import { INTENT_BODY_MAX_CHARS, MAX_SOURCE_CHARS } from '@devdigest/reviewer-core';

/** LLM structured output (server-only). Bounds that must reject sit here; length clamps run in filterOutput. */
export const BriefOutput = z.object({
  summary: z.string().trim().min(1),
  risks: z.array(
    z.object({
      kind: z.string(),
      title: z.string(),
      explanation: z.string(),
      severity: RiskSeverity,
      file_refs: z.array(z.string()),
    }),
  ),
  review_focus: z.array(
    z.object({
      file: z.string().min(1),
      line: z.number().int().positive(),
      reason: z.string().trim().min(1),
    }),
  ),
});
export type BriefOutput = z.infer<typeof BriefOutput>;

export const BRIEF_SCHEMA_NAME = 'PrBrief';

// Per attempt, retries, and the hard overall deadline (retries on 429/5xx sit inside each attempt).
export const LLM_ATTEMPT_TIMEOUT_MS = 30_000;
export const LLM_MAX_RETRIES = 1;
export const LLM_DEADLINE_MS = 62_000;
// Optional sources (issue fetch, doc read, blast read): 10 s + 62 s model stays under the 75 s POST bound.
export const SOURCE_TIMEOUT_MS = 10_000;

export const MAX_TOKENS_IN = 24_000;
export const BODY_MAX = INTENT_BODY_MAX_CHARS;
export const ISSUE_MAX = MAX_SOURCE_CHARS;
export const MAX_ISSUES = 3;
export const BLAST_SUMMARY_MAX = 2_000;
export const BLAST_PATHS_MAX = 200;
export const FILE_ROWS_MAX = 300;
export const DOC_MAX = 8_000;
export const DOCS_TOTAL_MAX = 24_000;

export const MAX_RISKS = 8;
export const MAX_FOCUS = 10;
export const MAX_REFS = 5;
/** Changed-line ranges listed per file row in the prompt (the rest are summarised as an ellipsis). */
export const MAX_RANGES = 8;
export const SUMMARY_MAX = 800;
export const REASON_MAX = 200;
export const TITLE_MAX = 120;
export const EXPLANATION_MAX = 600;

/** Blast-radius degraded reasons that mean "no usable data" (`index_partial` is still used). */
export const BLAST_UNAVAILABLE = ['flag_off', 'index_failed', 'repo_too_large', 'no_data'] as const;

export const TRUNC_MARK = '[… truncated …]';
