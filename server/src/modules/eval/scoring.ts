import type { EvalExpectationItem, Finding } from '@devdigest/shared';

/** Pure, deterministic eval scorer (no I/O, no LLM). Rules: AC-29 – AC-35. */

type Range = { file: string; start_line: number; end_line?: number };

const end = (r: Range) => r.end_line ?? r.start_line;
/** Same file and inclusive line ranges intersect. */
const overlaps = (a: Range, b: Range) =>
  a.file === b.file && a.start_line <= end(b) && b.start_line <= end(a);

export interface CaseScore {
  matched: EvalExpectationItem[];
  missed: EvalExpectationItem[];
  violated: EvalExpectationItem[];
  tp: number;
  fp: number;
  unlabeled: number;
  pass: boolean;
  /** Counts kept for run aggregation. */
  mustFind: number;
  kept: number;
  dropped: number;
}

export function scoreCase(
  items: EvalExpectationItem[],
  kept: Pick<Finding, 'file' | 'start_line' | 'end_line'>[],
  dropped: unknown[],
): CaseScore {
  const must = items.filter((i) => i.expectation === 'must_find');
  const mustNot = items.filter((i) => i.expectation === 'must_not_flag');
  const matched = new Set<EvalExpectationItem>();
  const violated = new Set<EvalExpectationItem>();
  let tp = 0;
  let fp = 0;
  let unlabeled = 0;

  for (const f of kept) {
    const hitMust = must.filter((i) => overlaps(f, i));
    const hitNot = mustNot.filter((i) => overlaps(f, i));
    hitMust.forEach((i) => matched.add(i));
    hitNot.forEach((i) => violated.add(i));
    if (hitMust.length) tp++;
    if (hitNot.length || items.length === 0) fp++; // EC-26: may be both TP and FP
    if (!hitMust.length && !hitNot.length && items.length > 0) unlabeled++;
  }

  const missed = must.filter((i) => !matched.has(i));
  return {
    matched: must.filter((i) => matched.has(i)),
    missed,
    violated: mustNot.filter((i) => violated.has(i)),
    tp,
    fp,
    unlabeled,
    pass: items.length === 0 ? kept.length === 0 : missed.length === 0 && violated.size === 0,
    mustFind: must.length,
    kept: kept.length,
    dropped: dropped.length,
  };
}

/** One case of a run: its score (absent when errored) and engine cost. */
export interface RunCaseInput {
  errored: boolean;
  score?: CaseScore;
  /** null = unpriced or errored (A-6). */
  cost_usd: number | null;
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

export function scoreRun(cases: RunCaseInput[]) {
  const ok = cases.flatMap((c) => (!c.errored && c.score ? [c.score] : []));
  const sum = (f: (s: CaseScore) => number) => ok.reduce((n, s) => n + f(s), 0);
  const kept = sum((s) => s.kept);
  const dropped = sum((s) => s.dropped);
  const tp = sum((s) => s.tp);
  const fp = sum((s) => s.fp);
  return {
    recall: ratio(sum((s) => s.matched.length), sum((s) => s.mustFind)),
    precision: ratio(tp, tp + fp),
    citation_accuracy: ratio(kept, kept + dropped),
    invalid_citations: dropped,
    unlabeled: sum((s) => s.unlabeled),
    cases_passed: ok.filter((s) => s.pass).length,
    cases_total: cases.length,
    errored: cases.filter((c) => c.errored).length,
    cost_usd: cases.some((c) => c.errored || c.cost_usd === null)
      ? null
      : cases.reduce((n, c) => n + (c.cost_usd ?? 0), 0),
  };
}
