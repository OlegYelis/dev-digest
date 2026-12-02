import { describe, it, expect } from 'vitest';
import type { SmartDiffRole } from '@devdigest/shared';
import { classifyFile } from '../src/modules/reviews/smart-diff/classify.js';

const CASES: [string, SmartDiffRole][] = [
  // boilerplate
  ['yarn.lock', 'boilerplate'],
  ['Cargo.lock', 'boilerplate'],
  ['package-lock.json', 'boilerplate'],
  ['web/pnpm-lock.yaml', 'boilerplate'],
  ['dist/app.js', 'boilerplate'],
  ['src/__snapshots__/x.ts', 'boilerplate'],
  ['src/a.generated.ts', 'boilerplate'],
  ['public/app.min.js', 'boilerplate'],
  ['package.json', 'boilerplate'], // D6: manifest is noise for a reviewer
  ['server/package.json', 'boilerplate'],
  // ordering: boilerplate is checked before tests → snapshot under a tests dir stays boilerplate
  ['__tests__/__snapshots__/x.snap', 'boilerplate'],
  // tests
  ['src/a.test.ts', 'tests'],
  ['src/a.test.tsx', 'tests'],
  ['src/a.spec.ts', 'tests'],
  ['server/test/helpers/db.ts', 'tests'],
  ['src/__tests__/a.ts', 'tests'],
  // ordering: tests before docs → e2e/README.md is tests (^e2e/ wins over \.md$)
  ['e2e/README.md', 'tests'],
  // wiring
  ['src/api/index.ts', 'wiring'],
  ['src/vite.config.ts', 'wiring'], // wiring beats core
  ['tsconfig.base.json', 'wiring'],
  ['.eslintrc.json', 'wiring'],
  ['server/.env.example', 'wiring'],
  ['docker-compose.dev.yml', 'wiring'],
  ['.github/workflows/ci.yml', 'wiring'],
  // ordering: wiring before docs → .claude/skills/security/SKILL.md is wiring (.claude/ wins over \.md$)
  ['.claude/skills/security/SKILL.md', 'wiring'],
  // docs
  ['README.md', 'docs'],
  ['docs/guide.txt', 'docs'],
  ['CHANGELOG', 'docs'],
  ['LICENSE', 'docs'],
  // core
  ['src/config.ts', 'core'], // `config.` alone is not wiring, only `.config.`
  ['Makefile', 'core'],
  ['src/middleware/ratelimit.ts', 'core'],
];

describe('classifyFile', () => {
  it.each(CASES)('%s → %s', (path, role) => {
    expect(classifyFile(path)).toBe(role);
  });
});
