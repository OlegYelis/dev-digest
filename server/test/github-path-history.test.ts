import { describe, it, expect } from 'vitest';
import { buildPathHistoryQuery, parsePathHistory } from '../src/adapters/github/octokit.js';

const node = (prs: unknown[]) => ({ nodes: [{ associatedPullRequests: { nodes: prs } }] });
const REPO = 'o/r';
const prNode = { number: 7, title: 'T', mergedAt: '2026-01-01T00:00:00Z', author: { login: 'bob' }, baseRepository: { nameWithOwner: 'O/R' } };

describe('buildPathHistoryQuery', () => {
  it('declares $p0/$p1 variables and contains no path text', () => {
    const q = buildPathHistoryQuery(2);
    expect(q).toContain('$p0: String!');
    expect(q).toContain('p1: history(path: $p1');
    expect(q).not.toContain('src/');
  });
});

describe('parsePathHistory', () => {
  const paths = ['src/a.ts', 'src/b.ts'];
  it('maps aliases back to paths; null author → unknown; no history → []', () => {
    const out = parsePathHistory(
      { repository: { object: { p0: node([prNode, { ...prNode, number: 8, author: null }]), p1: { nodes: [] } } } },
      paths,
      REPO,
    );
    expect(out['src/a.ts']).toEqual([
      { number: 7, title: 'T', mergedAt: '2026-01-01T00:00:00Z', author: 'bob' },
      { number: 8, title: 'T', mergedAt: '2026-01-01T00:00:00Z', author: 'unknown' },
    ]);
    expect(out['src/b.ts']).toEqual([]);
  });
  it('null object (base ref gone) → {}', () => {
    expect(parsePathHistory({ repository: { object: null } }, paths, REPO)).toEqual({});
  });
  it('node without number throws', () => {
    expect(() => parsePathHistory({ repository: { object: { p0: node([{ title: 'x', mergedAt: null, author: null }]) } } }, paths, REPO)).toThrow();
  });
  it('drops PRs from other repos in the fork network (number collisions)', () => {
    const upstream = { ...prNode, number: 11, baseRepository: { nameWithOwner: 'upstream/r' } };
    const gone = { ...prNode, number: 12, baseRepository: null };
    const out = parsePathHistory({ repository: { object: { p0: node([prNode, upstream, gone]) } } }, ['src/a.ts'], REPO);
    expect(out['src/a.ts']!.map((p) => p.number)).toEqual([7]);
  });
  it('broken data throws', () => {
    expect(() => parsePathHistory({ nope: 1 }, paths, REPO)).toThrow();
  });
});
