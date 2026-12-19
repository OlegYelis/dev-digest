import { describe, expect, it } from 'vitest';
import {
  countUsedBy,
  docType,
  estimateTokens,
  isValidDocPath,
  matchesSearchGlobs,
  validatePathList,
} from '../src/modules/context/helpers.js';

const GLOBS = ['**/{specs,docs,insights}/**/*.md'];

describe('isValidDocPath', () => {
  it.each(['specs/a.md', '.devdigest/specs/c.md', 'server/docs/b.md'])('accepts %s', (p) => {
    expect(isValidDocPath(p)).toBe(true);
  });
  it.each(['docs/a"b.md', 'docs/a<b.md', 'docs/a>b.md', 'docs\\a.md', 'docs/a\x01.md', '/etc/x.md', '../../etc/passwd.md', 'docs/../x.md', 'node_modules/p/docs/y.md', '.git/docs/y.md', '.next/docs/y.md', 'dist/docs/y.md', 'build/specs/y.md', 'docs/a.txt', ''])(
    'rejects %j',
    (p) => {
      expect(isValidDocPath(p)).toBe(false);
    },
  );
  it('rejects a 513-char path', () => {
    expect(isValidDocPath(`docs/${'a'.repeat(513 - 8)}.md`)).toBe(false);
    expect(isValidDocPath(`docs/${'a'.repeat(512 - 8)}.md`)).toBe(true);
  });
});

describe('matchesSearchGlobs', () => {
  it('matches dot-directories and ignores non-doc dirs', () => {
    expect(matchesSearchGlobs('.devdigest/specs/c.md', GLOBS)).toBe(true);
    expect(matchesSearchGlobs('specs/a.md', GLOBS)).toBe(true);
    expect(matchesSearchGlobs('src/e.md', GLOBS)).toBe(false);
    expect(matchesSearchGlobs('README.md', GLOBS)).toBe(false);
  });
});

describe('docType', () => {
  it('picks the closest of specs/docs/insights', () => {
    expect(docType('docs/specs/x.md')).toBe('specs');
    expect(docType('specs/docs/y.md')).toBe('docs');
    expect(docType('server/insights/z.md')).toBe('insights');
    expect(docType('README.md')).toBeNull();
  });
});

describe('estimateTokens', () => {
  it('rounds up chars/4', () => {
    expect(estimateTokens(1268)).toBe(317);
    expect(estimateTokens(1269)).toBe(318);
  });
});

describe('validatePathList', () => {
  it('dedupes and accepts valid paths', () => {
    expect(validatePathList(['specs/a.md', 'specs/b.md', 'specs/a.md'])).toEqual({ ok: ['specs/a.md', 'specs/b.md'] });
  });
  it.each([['/etc/x.md'], ['../x.md'], [`docs/${'a'.repeat(520)}.md`]])('rejects %j', (p) => {
    expect(validatePathList([p])).toHaveProperty('error');
  });
  it('rejects 51 entries but allows 50', () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => `docs/${i}.md`);
    expect(validatePathList(mk(51))).toHaveProperty('error');
    expect(validatePathList(mk(50))).toHaveProperty('ok');
  });
});

describe('countUsedBy', () => {
  const agents = [
    { id: 'A', contextPaths: ['specs/a.md'] },
    { id: 'B', contextPaths: [] },
  ];
  const skill = (o: Partial<{ enabled: boolean; flagged: boolean }> = {}) => ({
    id: 'S', enabled: true, flagged: false, contextPaths: ['specs/a.md'], ...o,
  });
  const links = [
    { agentId: 'A', skillId: 'S', enabled: true },
    { agentId: 'B', skillId: 'S', enabled: true },
  ];
  it('counts distinct agents, direct plus inherited', () => {
    expect(countUsedBy(agents, [skill()], links).get('specs/a.md')).toBe(2);
  });
  it('ignores unchecked links, disabled and flagged skills', () => {
    expect(countUsedBy(agents, [skill()], links.map((l) => ({ ...l, enabled: false }))).get('specs/a.md')).toBe(1);
    expect(countUsedBy(agents, [skill({ enabled: false })], links).get('specs/a.md')).toBe(1);
    expect(countUsedBy(agents, [skill({ flagged: true })], links).get('specs/a.md')).toBe(1);
  });
});
