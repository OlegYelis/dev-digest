import { z } from 'zod';

/** Ranked file paths offered to the model in step 1. */
export const SAMPLE_POOL = 40;
/** Max files the model may pick for step 2. */
export const MAX_PICKED_FILES = 8;
/** Per-file content cap sent to the model (keeps the prompt cheap). */
export const MAX_FILE_CHARS = 6_000;

/** Background job kind for a (re-)scan. */
export const EXTRACT_JOB_KIND = 'conventions.extract';
/** Per model call; two calls must fit inside JobRunner's 120s job timeout. */
export const LLM_TIMEOUT_MS = 55_000;
/** Scan stages in order — progress is step/total of this list. */
export const SCAN_STAGES = ['selecting', 'reading', 'extracting', 'saving'] as const;

/** Step 1: which sampled files best show the house rules. */
export const ConventionFileSelection = z.object({
  paths: z.array(z.string()),
});
export type ConventionFileSelection = z.infer<typeof ConventionFileSelection>;

/** Step 2: candidate rules, each citing a verbatim snippet from a sent file. */
export const ConventionExtraction = z.object({
  conventions: z.array(
    z.object({
      rule: z.string(),
      evidence_path: z.string(),
      evidence_snippet: z.string(),
      confidence: z.number().min(0).max(1),
    }),
  ),
});
export type ConventionExtraction = z.infer<typeof ConventionExtraction>;

export const SELECTION_SYSTEM_PROMPT = `You help extract a team's coding conventions from a repository.
You get a list of the repository's most important file paths.
Pick up to ${MAX_PICKED_FILES} files that together best show the team's house rules:
file naming, module layout, error handling, validation, data access, testing style.
Prefer a mix of layers over many similar files. Return only paths from the list.`;

export const EXTRACTION_SYSTEM_PROMPT = `You extract a team's coding conventions from source files.
Return rules that are followed consistently in the code — not generic best practices.
Each rule must be one short imperative sentence a code reviewer can check
(e.g. "Throw AppError subclasses instead of sending error replies from routes").
For every rule cite evidence: evidence_path is one of the given file paths and
evidence_snippet is 1-6 lines copied VERBATIM from that file that show the rule.
confidence (0..1) reflects how consistently the rule is followed in what you saw.
Return at most 12 rules; skip anything you cannot back with a verbatim snippet.`;
