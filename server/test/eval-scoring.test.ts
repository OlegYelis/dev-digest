import { describe, it, expect, vi } from 'vitest';
import type { EvalExpectationItem } from '@devdigest/shared';
import { scoreCase, scoreRun, type RunCaseInput } from '../src/modules/eval/scoring.js';

// The scorer must never reach an LLM provider: importing any of these throws.
vi.mock('../src/adapters/llm/openai.js', () => {
  throw new Error('LLM import');
});
vi.mock('../src/adapters/llm/anthropic.js', () => {
  throw new Error('LLM import');
});

const mf = (file: string, s: number, e?: number): EvalExpectationItem => ({
  expectation: 'must_find',
  file,
  start_line: s,
  end_line: e,
});
const mn = (file: string, s: number, e?: number): EvalExpectationItem => ({
  ...mf(file, s, e),
  expectation: 'must_not_flag',
});
const f = (file: string, s: number, e = s) => ({ file, start_line: s, end_line: e });

describe('scoreCase', () => {
  // AC-29: inclusive overlap on the same file only.
  it('matches overlapping range 10-12 vs 12-15', () => {
    expect(scoreCase([mf('a.ts', 12, 15)], [f('a.ts', 10, 12)], []).matched).toHaveLength(1);
  });
  it('does not match 10-11 vs 12-15', () => {
    expect(scoreCase([mf('a.ts', 12, 15)], [f('a.ts', 10, 11)], []).missed).toHaveLength(1);
  });
  it('does not match another file with the same lines', () => {
    expect(scoreCase([mf('a.ts', 12, 15)], [f('b.ts', 12, 15)], []).matched).toHaveLength(0);
  });
  it('treats a missing end_line as start_line', () => {
    expect(scoreCase([mf('a.ts', 5)], [f('a.ts', 5)], []).matched).toHaveLength(1);
    expect(scoreCase([mf('a.ts', 5)], [f('a.ts', 6, 8)], []).matched).toHaveLength(0);
  });

  // AC-30: must_not_flag hit is a false positive.
  it('counts a must_not_flag hit as FP and fails the case', () => {
    const s = scoreCase([mf('a.ts', 1), mn('a.ts', 10, 12)], [f('a.ts', 1), f('a.ts', 11)], []);
    expect(s).toMatchObject({ tp: 1, fp: 1, pass: false });
    expect(s.violated).toHaveLength(1);
  });
  // AC-30 / AC-33: empty expectation list.
  it('counts findings of an empty-expectation case as FP', () => {
    expect(scoreCase([], [f('a.ts', 1)], [])).toMatchObject({ fp: 1, unlabeled: 0, pass: false });
    expect(scoreCase([], [], [])).toMatchObject({ fp: 0, pass: true });
  });

  // AC-32: count-once rules.
  it('two findings on one item: matched 1, tp 2', () => {
    const s = scoreCase([mf('a.ts', 10, 20)], [f('a.ts', 10), f('a.ts', 15)], []);
    expect(s.matched).toHaveLength(1);
    expect(s.tp).toBe(2);
  });
  it('one finding over two items: matched 2, tp 1', () => {
    const s = scoreCase([mf('a.ts', 1, 3), mf('a.ts', 5, 7)], [f('a.ts', 1, 7)], []);
    expect(s.matched).toHaveLength(2);
    expect(s.tp).toBe(1);
  });

  // AC-33: pass table.
  it.each([
    ['all matched, none violated', [mf('a.ts', 1)], [f('a.ts', 1)], true],
    ['one missed', [mf('a.ts', 1), mf('a.ts', 9)], [f('a.ts', 1)], false],
    ['only must_not_flag, no hit', [mn('a.ts', 1)], [], true],
    ['only must_not_flag, hit', [mn('a.ts', 1)], [f('a.ts', 1)], false],
  ])('pass: %s', (_n, items, kept, pass) => {
    expect(scoreCase(items, kept, []).pass).toBe(pass);
  });

  // EC-26: hits both a must_find and a must_not_flag.
  it('TP and FP at once; case fails', () => {
    const s = scoreCase([mf('a.ts', 1, 5), mn('a.ts', 3, 4)], [f('a.ts', 3)], []);
    expect(s).toMatchObject({ tp: 1, fp: 1, pass: false });
  });

  // AC-35: unlabeled findings.
  it('counts unlabeled findings without FP', () => {
    const s = scoreCase([mf('a.ts', 1)], [f('a.ts', 1), f('a.ts', 50)], []);
    expect(s).toMatchObject({ tp: 1, fp: 0, unlabeled: 1 });
  });
});

describe('scoreRun', () => {
  const run = (cases: RunCaseInput[]) => scoreRun(cases);
  const ok = (items: EvalExpectationItem[], kept: ReturnType<typeof f>[], dropped: unknown[] = [], cost: number | null = 1): RunCaseInput => ({
    errored: false,
    score: scoreCase(items, kept, dropped),
    cost_usd: cost,
  });

  // AC-31: ratios over non-errored cases.
  it('computes recall, precision and citation accuracy', () => {
    const r = run([
      ok([mf('a.ts', 1), mf('a.ts', 9)], [f('a.ts', 1), f('a.ts', 20)], [{}]),
      { errored: true, cost_usd: null },
    ]);
    expect(r).toMatchObject({ recall: 0.5, precision: 1, citation_accuracy: 2 / 3, invalid_citations: 1, unlabeled: 1, cases_passed: 0, cases_total: 2, errored: 1 });
  });
  // EC-14 / EC-15: zero denominators are null.
  it('zero findings: recall 0, precision and citation null', () => {
    const r = run([ok([mf('a.ts', 1)], [])]);
    expect(r).toMatchObject({ recall: 0, precision: null, citation_accuracy: null });
  });
  it('only must_not_flag cases: recall null', () => {
    expect(run([ok([mn('a.ts', 1)], [])]).recall).toBeNull();
  });

  // AC-28 / A-6: cost.
  it('sums cost when all priced', () => {
    expect(run([ok([], [], [], 0.25), ok([], [], [], 0.5)]).cost_usd).toBe(0.75);
  });
  it('cost null when one case is unpriced', () => {
    expect(run([ok([], [], [], 0.25), ok([], [], [], null)]).cost_usd).toBeNull();
  });
  it('cost null when one case errored', () => {
    expect(run([ok([], [], [], 0.25), { errored: true, cost_usd: null }]).cost_usd).toBeNull();
  });
});

describe('determinism (AC-34, NFR-1)', () => {
  it('returns deep-equal output for identical input', () => {
    const items = [mf('a.ts', 1, 5), mn('a.ts', 9)];
    const kept = [f('a.ts', 2), f('a.ts', 9)];
    expect(scoreCase(items, kept, [])).toEqual(scoreCase(items, kept, []));
  });
  it('scores 200 cases x 50 findings in under 200 ms', () => {
    const items = [mf('a.ts', 1, 100), mn('a.ts', 500, 600)];
    const kept = Array.from({ length: 50 }, (_, i) => f('a.ts', i * 3 + 1));
    const t0 = performance.now();
    scoreRun(Array.from({ length: 200 }, () => ({ errored: false, score: scoreCase(items, kept, []), cost_usd: 0 })));
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
