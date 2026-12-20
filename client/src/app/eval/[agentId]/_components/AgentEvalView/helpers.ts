import type { EvalDashboard } from "@devdigest/shared";

export const WINDOWS = [7, 30, 90] as const;
export type Window = (typeof WINDOWS)[number];

/** Non-null values of one metric across the trend, for a Sparkline. */
export const sparkline = (trend: EvalDashboard["trend"], m: "recall" | "precision" | "citation_accuracy"): number[] =>
  trend.flatMap((p) => (p[m] == null ? [] : [p[m]]));

