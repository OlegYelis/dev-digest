import type { EvalTrendPoint } from "@devdigest/shared";

export type TrendMetric = "recall" | "precision" | "citation_accuracy";
export const TREND_METRICS: TrendMetric[] = ["recall", "precision", "citation_accuracy"];

/** One value per point, null stays a gap. */
export const metricSeries = (trend: EvalTrendPoint[], m: TrendMetric): (number | null)[] => trend.map((p) => p[m]);

/** Indexes of points whose dataset version differs from the previous point (AC-42). */
export function datasetBoundaries(trend: EvalTrendPoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < trend.length; i++) if (trend[i]!.dataset_version !== trend[i - 1]!.dataset_version) out.push(i);
  return out;
}

/** Auto y-domain: floor of the lowest value to 0.1 (at most 0.8), top fixed at 1 — keeps lines readable but ticks even. */
export function trendDomain(series: (number | null)[][]): { yMin: number; yMax: number } {
  const vals = series.flat().filter((v): v is number => v != null);
  const min = vals.length ? Math.min(...vals) : 0;
  return { yMin: Math.min(0.8, Math.floor(min * 10) / 10), yMax: 1 };
}
