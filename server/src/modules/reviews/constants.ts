/**
 * Review module constants.
 */

/**
 * Studio review strategy. 'single-pass' = send the WHOLE diff in ONE LLM call.
 * We deliberately do NOT use 'auto'/map-reduce by default: map-reduce makes one
 * call PER FILE, which is slow and fragile (any single file's transient 5xx
 * fails the entire run) and unnecessary — the whole diff already fits the
 * model's context.
 */
export const REVIEW_STRATEGY = 'single-pass' as const;

// ---- PR intent classifier ---------------------------------------------------
export const INTENT_MAX_ISSUES = 5;
export const INTENT_MAX_DOCS = 5;
export const INTENT_DOC_MAX_BYTES = 200_000;
export const INTENT_LLM_TIMEOUT_MS = 30_000;
export const INTENT_DOC_EXT = ['.md', '.mdx', '.txt'] as const;
/** Hosts that need auth: reported unavailable (`auth_required`), never fetched. */
export const INTENT_AUTH_HOSTS = ['notion.so', 'notion.site', 'atlassian.net', 'linear.app', 'docs.google.com', 'drive.google.com'] as const;

// ---- Smart diff (file roles) ------------------------------------------------
export const SMART_DIFF_ROLE_ORDER = ['core', 'tests', 'wiring', 'docs', 'boilerplate'] as const;

/** First match wins, in this order; anything unmatched is `core`. */
export const SMART_DIFF_RULES: { role: 'boilerplate' | 'tests' | 'wiring' | 'docs'; re: RegExp[] }[] = [
  {
    role: 'boilerplate',
    re: [
      /\.lock$/,
      /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock)$/,
      /(^|\/)(dist|build)\//,
      /(^|\/)__snapshots__\//,
      /\.snap$/,
      /\.generated\./,
      /\.min\.js$/,
      /(^|\/)package\.json$/,
    ],
  },
  {
    role: 'tests',
    re: [/\.test\.tsx?$/, /\.spec\.ts$/, /(^|\/)(test|tests|__tests__)\//, /^e2e\//],
  },
  {
    role: 'wiring',
    re: [
      /(^|\/)index\.(ts|js)$/,
      /\.config\./,
      /(^|\/)tsconfig[^/]*\.json$/,
      /(^|\/)\.eslintrc/,
      /(^|\/)\.env/,
      /(^|\/)docker-compose[^/]*\.yml$/,
      /(^|\/)\.(github|claude)\//,
    ],
  },
  {
    role: 'docs',
    re: [/\.md$/, /(^|\/)docs\//, /(^|\/)(README|CHANGELOG)/, /(^|\/)LICENSE$/],
  },
];
