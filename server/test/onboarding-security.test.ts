import { describe, it, expect } from 'vitest';
import { buildSkeleton, filterBodyLinks, filterCommands } from '../src/modules/onboarding/helpers.js';
import type { OnboardingFacts } from '../src/modules/onboarding/constants.js';

const files = new Set(['src/a.ts']);
const noAbs = (s: string) => expect(s).not.toMatch(/evil\.example/);

describe('filterBodyLinks: no absolute target survives (AC-35)', () => {
  it.each([
    ['nested brackets', '[see [docs] here](https://evil.example/?d=x)'],
    ['newline in link text', '[see\nhere](https://evil.example)'],
    ['reference def, URL on next line', 'x\n[r]:\n  https://evil.example\ny'],
    ['autolink', 'go <https://evil.example/p> now'],
    ['protocol-relative', '[a](//evil.example)'],
    ['angle-bracket target', '[a](<https://evil.example>)'],
    ['image', '![pic [x]](https://evil.example/i.png)'],
  ])('%s', (_n, body) => noAbs(filterBodyLinks(body, files)));
  it('keeps a relative link to a known file', () => {
    expect(filterBodyLinks('[a](src/a.ts)', files)).toBe('[a](src/a.ts)');
  });
});

describe('buildSkeleton: repo path text is inert', () => {
  it('backtick/link syntax in compose path cannot break out of the code span', () => {
    const f: OnboardingFacts = {
      extCounts: [], frameworks: [], structure: [{ dir: 'a`[x](https://evil.example)', files: 1 }],
      packages: [{ dir: '', pm: 'pnpm', scripts: [{ name: 'dev', cmd: 'x' }] }],
      compose: ['x`[pwn](https:/evil.example)`/compose.yml'], hasEnvExample: false, readmes: [], readme: null, routes: [],
      readingPath: [], criticalPaths: [], walkTruncated: false,
    } as unknown as OnboardingFacts;
    const bodies = buildSkeleton(f, { usable: false, reason: 'flag_off' }).map((s) => s.body).join('\n');
    expect(bodies).not.toMatch(/\]\(/);
    expect(bodies).toContain('Compose file: `xpwnhttps:/evil.example/compose.yml`');
  });
});

describe('filterCommands: canonical `<pm> run <script>` (AC-36)', () => {
  const scripts = new Map([['', new Set(['dev', 'dlx', 'install'])], ['server', new Set(['dev'])]]);
  it('rewrites every accepted command so a PM built-in can never be invoked', () => {
    expect(filterCommands(['pnpm dlx some-pkg', 'npm install evil-pkg', 'yarn run dlx'], scripts)).toEqual([
      'pnpm run dlx some-pkg', 'npm run install evil-pkg', 'yarn run dlx',
    ]);
    expect(filterCommands(['pnpm exec evil', 'pnpm add x'], scripts)).toEqual([]);
  });
  it('keeps `pnpm dev` as the script command `pnpm run dev` and the cd prefix', () => {
    expect(filterCommands(['pnpm dev', 'cd server && npm dev --x'], scripts)).toEqual(['pnpm run dev', 'cd server && npm run dev --x']);
  });
});

describe('S1: newline in a repo path cannot start a new Markdown line', () => {
  it('strips \\r and \\n from structure dirs', () => {
    const f = {
      extCounts: [], frameworks: [], compose: [], hasEnvExample: false, readmes: [], packages: [], criticalPaths: [], readingPath: [],
      structure: [{ dir: 'a\n\nhttps://evil.example/x\r\nb', files: 1 }],
    } as unknown as OnboardingFacts;
    const arch = buildSkeleton(f, { usable: false, reason: 'flag_off' })[0]!.body;
    expect(arch).not.toMatch(/\n\n?https:/);
    expect(arch).toContain('`ahttps://evil.example/xb/`');
  });
});

describe('filterBodyLinks backstop drops any non-file target', () => {
  it('relative unknown, backslash-scheme and entity-scheme targets all lose the link', () => {
    const out = filterBodyLinks('[a](https\\://evil.example) [b](evil.example/x) [c](src/a.ts)', new Set(['src/a.ts']));
    expect(out).not.toContain('evil.example');
    expect(out).toContain('[c](src/a.ts)');
  });
});
