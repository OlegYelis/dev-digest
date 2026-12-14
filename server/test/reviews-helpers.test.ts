import { describe, it, expect } from 'vitest';
import { taskLine, resolveRunDocPaths, budgetProjectContext } from '../src/modules/reviews/helpers.js';

/**
 * Unit coverage for the review task-line. The key invariant: our trusted
 * instruction always tells the model to review the whole diff and never
 * withhold a security/correctness finding — no matter what the PR text claims.
 */

describe('taskLine', () => {
  const pull = { number: 3, title: 'test: vulnerable fixture', author: 'burnjohn' } as never;

  it('names the PR being reviewed', () => {
    const line = taskLine(pull);
    expect(line).toContain('#3');
    expect(line).toContain('test: vulnerable fixture');
  });

  it('keeps the non-negotiable "never withhold security" rule', () => {
    const line = taskLine(pull);
    expect(line).toMatch(/never .*withhold .*(or downgrade )?.*security/i);
    expect(line).toMatch(/review the entire diff/i);
  });
});

describe('resolveRunDocPaths', () => {
  it('R21: agent paths first, then skills in order, first occurrence wins', () => {
    expect(resolveRunDocPaths(['a.md', 'b.md'], [['c.md', 'a.md'], ['d.md', 'b.md']])).toEqual([
      'a.md', 'b.md', 'c.md', 'd.md',
    ]);
  });
});

describe('budgetProjectContext', () => {
  const limits = { maxDocChars: 40_000, maxRunChars: 120_000 };
  const doc = (path: string, n: number) => ({ path, content: 'x'.repeat(n), edited: false });

  it('R30: a doc over the per-doc cap is cut to 40k plus a marker and noted', () => {
    const r = budgetProjectContext([doc('a.md', 50_000)], limits);
    expect(r.injected[0]!.content.startsWith('x'.repeat(40_000))).toBe(true);
    expect(r.injected[0]!.content.endsWith('[… truncated: first 40000 of 50000 characters]')).toBe(true);
    expect(r.notes).toHaveLength(1);
    expect(r.missing).toEqual([]);
  });

  it('R31: 4 docs x 50k -> 3 injected at 40k each, the 4th over total cap', () => {
    const r = budgetProjectContext(['a', 'b', 'c', 'd'].map((n) => doc(`${n}.md`, 50_000)), limits);
    expect(r.injected.map((d) => d.path)).toEqual(['a.md', 'b.md', 'c.md']);
    expect(r.missing).toEqual([{ path: 'd.md', reason: 'over total cap' }]);
  });

  it('R31: after the cap trips, later (even small) docs are dropped too', () => {
    const r = budgetProjectContext(
      [doc('a.md', 40_000), doc('b.md', 40_000), doc('c.md', 39_000), doc('d.md', 5_000), doc('e.md', 10)],
      limits,
    );
    expect(r.injected.map((d) => d.path)).toEqual(['a.md', 'b.md', 'c.md']);
    expect(r.missing.map((m) => m.path)).toEqual(['d.md', 'e.md']);
  });
});
