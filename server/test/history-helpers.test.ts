import { describe, it, expect } from 'vitest';
import { PrHistory } from '@devdigest/shared';
import { toPrHistory, overlapNote } from '../src/modules/history/helpers.js';

const pr = (number: number, mergedAt: string | null, extra = {}) => ({ number, title: `PR ${number}`, mergedAt, author: 'a', ...extra });

describe('toPrHistory', () => {
  it('groups one PR across paths into one item with both files', () => {
    const h = toPrHistory({ 'a.ts': [pr(401, '2026-03-18T10:00:00Z')], 'b.ts': [pr(401, '2026-03-18T10:00:00Z')] }, 1);
    expect(h.history).toHaveLength(1);
    expect(h.history[0]).toMatchObject({ pr_number: 401, files_overlap: ['a.ts', 'b.ts'], merged_at: '2026-03-18T10:00:00Z' });
    expect(PrHistory.parse(h)).toEqual(h);
  });
  it('excludes the PR itself and unmerged PRs', () => {
    const h = toPrHistory({ 'a.ts': [pr(10, '2026-01-01T00:00:00Z'), pr(8, null), pr(7, '2026-01-02T00:00:00Z')] }, 10);
    expect(h.history.map((i) => i.pr_number)).toEqual([7]);
  });
  it('sorts by merged_at desc then number desc', () => {
    const h = toPrHistory({ 'a.ts': [pr(1, '2026-01-01T00:00:00Z'), pr(2, '2026-02-01T00:00:00Z'), pr(3, '2026-02-01T00:00:00Z')] }, 99);
    expect(h.history.map((i) => i.pr_number)).toEqual([3, 2, 1]);
  });
  it('caps at 5', () => {
    const pulls = Array.from({ length: 8 }, (_, i) => pr(i + 1, `2026-01-0${i + 1}T00:00:00Z`));
    expect(toPrHistory({ 'a.ts': pulls }, 99).history).toHaveLength(5);
  });
  it('ignores a path with no PRs; empty input → empty history', () => {
    expect(toPrHistory({ 'a.ts': [] }, 1)).toEqual({ history: [] });
    expect(toPrHistory({}, 1)).toEqual({ history: [] });
  });
});

describe('toPrHistory — prior only', () => {
  it('keeps only PRs merged before this PR was opened (GitHub `Z` vs ISO `.000Z` formats)', () => {
    const byPath = { 'a.ts': [pr(4, '2026-11-24T17:07:59Z'), pr(7, '2026-11-30T10:00:00Z'), pr(2, '2026-11-23T09:00:00Z')] };
    const opened = new Date('2026-11-24T17:07:59.000Z');
    expect(toPrHistory(byPath, 5, opened).history.map((h) => h.pr_number)).toEqual([2]);
    expect(toPrHistory(byPath, 5, null).history.map((h) => h.pr_number)).toEqual([7, 4, 2]);
  });
});

describe('overlapNote', () => {
  it('formats 1, 3 and 5 files', () => {
    expect(overlapNote(['a'])).toBe('Touched `a`.');
    expect(overlapNote(['a', 'b', 'c'])).toBe('Touched `a`, `b`, `c`.');
    expect(overlapNote(['a', 'b', 'c', 'd', 'e'])).toBe('Touched `a`, `b`, `c` and 2 more.');
  });
});
