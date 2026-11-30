/** Skills module constants (S3, S7, S12). */

/** Stats window (S12): runs / findings from the last 30 days. */
export const STATS_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export const INITIAL_SKILL_VERSION = 1;
export const INITIAL_VERSION_MESSAGE = 'Initial version';
export const UPDATED_BODY_MESSAGE = 'Updated body';

/** S7 — decoded upload limit and SKILL.md uncompressed limit (zip-bomb guard). */
export const MAX_IMPORT_UPLOAD_BYTES = 1024 * 1024;
export const MAX_SKILL_MD_BYTES = 64 * 1024;
/** Route bodyLimit for the preview: base64 of 1 MB (~1.37 MB) + JSON envelope. */
export const IMPORT_BODY_LIMIT = 1_572_864;

export const SKILL_MD = 'SKILL.md';
export const FALLBACK_SKILL_NAME = 'imported-skill';
