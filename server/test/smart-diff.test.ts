import { describe, it, expect } from 'vitest';
import { SmartDiff } from '@devdigest/shared';
import { buildSmartDiff, findingLinesByFile } from '../src/modules/reviews/smart-diff/build.js';

const f = (file: string, startLine: number, dismissedAt: Date | null = null) => ({
  file,
  startLine,
  dismissedAt,
});
const files = [
  { path: 'package.json', additions: 1, deletions: 1 },
  { path: 'src/a.ts', additions: 10, deletions: 2 },
  { path: 'docs/x.md', additions: 3, deletions: 0 },
  { path: 'src/b.ts', additions: 5, deletions: 5 },
  { path: 'src/a.test.ts', additions: 4, deletions: 0 },
];

describe('findingLinesByFile', () => {
  it('keeps latest review per agent, drops dismissed, dedups and sorts', () => {
    const m = findingLinesByFile([
      { id: 'r3', agentId: 'A', kind: 'review', findings: [f('src/a.ts', 9), f('src/a.ts', 3), f('src/a.ts', 3), f('src/b.ts', 1, new Date())] },
      { id: 'r2', agentId: 'A', kind: 'review', findings: [f('src/b.ts', 7)] }, // older run of same agent
      { id: 'r1', agentId: null, kind: 'review', findings: [f('src/b.ts', 2)] },
      { id: 's1', agentId: 'B', kind: 'summary', findings: [f('src/a.ts', 99)] },
    ]);
    expect(m.get('src/a.ts')).toEqual([3, 9]);
    expect(m.get('src/b.ts')).toEqual([2]);
  });

  it('is empty without reviews (FM9)', () => {
    expect(findingLinesByFile([]).size).toBe(0);
  });
});

// Keep in sync with the client twin: client/src/components/findings-summary/helpers.test.ts
// (same newest-first fixture, same expected active (file:start_line) set).
describe('findingLinesByFile filter parity (client/server twin)', () => {
  it('yields exactly the shared expected active (file, start_line) pairs', () => {
    const m = findingLinesByFile([
      { id: 'r1', agentId: 'A', kind: 'review', findings: [f('a.ts', 3), f('a.ts', 9, new Date())] }, // A newest
      { id: 'r2', agentId: 'A', kind: 'review', findings: [f('old.ts', 1)] }, // A older -> ignored
      { id: 'r3', agentId: 'B', kind: 'review', findings: [f('d.ts', 7), f('b.ts', 4)] },
      { id: 'r4', agentId: 'C', kind: 'summary', findings: [f('sum.ts', 5)] }, // not a review
      { id: 'r5', agentId: null, kind: 'review', findings: [f('n.ts', 2)] }, // null agent keyed by review id
    ]);
    const pairs = [...m].flatMap(([file, ls]) => ls.map((l) => `${file}:${l}`)).sort();
    expect(pairs).toEqual(['a.ts:3', 'b.ts:4', 'd.ts:7', 'n.ts:2']);
  });
});

describe('buildSmartDiff', () => {
  const lines = findingLinesByFile([
    { id: 'r', agentId: 'A', kind: 'review', findings: [f('src/a.ts', 4), f('src/b.ts', 6), f('ghost.ts', 1)] },
  ]);
  const out = buildSmartDiff(files, lines);

  it('orders groups by role, keeps pr_files order, omits empty groups', () => {
    expect(out.groups.map((g) => g.role)).toEqual(['core', 'tests', 'docs', 'boilerplate']); // no wiring
    expect(out.groups[0]!.files.map((x) => x.path)).toEqual(['src/a.ts', 'src/b.ts']);
  });

  it('fills finding_lines for those files only; ignores files not in pr_files (FM3)', () => {
    expect(out.groups[0]!.files.map((x) => x.finding_lines)).toEqual([[4], [6]]);
    expect(JSON.stringify(out)).not.toContain('ghost.ts');
    expect(out.split_suggestion).toEqual({ too_big: false, total_lines: 31, proposed_splits: [] });
  });

  it('is schema-valid, and empty for no files (FM6)', () => {
    expect(() => SmartDiff.parse(out)).not.toThrow();
    expect(buildSmartDiff([], new Map())).toEqual({
      groups: [],
      split_suggestion: { too_big: false, total_lines: 0, proposed_splits: [] },
    });
  });
});
