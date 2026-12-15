import type { SmartDiffRole } from '@devdigest/shared';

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

/** Pure path → role mapping. Route-independent: also reusable as a pre-prompt filter. */
export function classifyFile(path: string): SmartDiffRole {
  for (const { role, re } of SMART_DIFF_RULES) {
    if (re.some((r) => r.test(path))) return role;
  }
  return 'core';
}
