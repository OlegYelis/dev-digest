/** Recognised doc-type directory names and path rules for project-context documents. */
export const DOC_TYPES = ['specs', 'docs', 'insights'] as const;
export const EXCLUDED_SEGMENTS = ['.git', 'node_modules', '.next', 'dist', 'build'] as const;
/** Characters that could break the `<project-context path="…">` delimiter or the filesystem. */
const FORBIDDEN_LITERALS = /["<>\\]/;
/** `.test()`-compatible; control chars (0x00-0x1f, 0x7f) are checked by char code, not a regex range. */
export const FORBIDDEN_PATH_CHARS = {
  test: (s: string): boolean =>
    FORBIDDEN_LITERALS.test(s) || [...s].some((c) => c.charCodeAt(0) <= 0x1f || c.charCodeAt(0) === 0x7f),
};
export const TOKEN_CHARS = 4;
