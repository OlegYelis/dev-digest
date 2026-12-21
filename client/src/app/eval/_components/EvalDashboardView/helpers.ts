import type { EvalRunSummary } from "@devdigest/shared";

/** A run shows metrics only once it has finished (completed, or partial with the cases that ran). */
export const hasMetrics = (r: Pick<EvalRunSummary, "status">) => r.status === "completed" || r.status === "partial";

/** "4/5" for the pass column / last-run line. */
export const passFraction = (r: Pick<EvalRunSummary, "cases_passed" | "cases_total">) =>
  `${r.cases_passed}/${r.cases_total}`;

/** The run-all button needs something to run: at least one agent with eval cases (the DTO lists only those). */
export const isEmpty = (d: { agents: unknown[] } | undefined) => !d || d.agents.length === 0;
