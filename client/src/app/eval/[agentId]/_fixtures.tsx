/* Test-only fixtures + providers for the /eval/[agentId] route. */
import React from "react";
import { render, type RenderResult } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EvalDashboard, EvalRunSummary, EvalRunDetail } from "@devdigest/shared";
import evalMessages from "../../../../messages/en/eval.json";

export const run = (o: Partial<EvalRunSummary> = {}): EvalRunSummary => ({
  id: "r1", owner_kind: "agent", owner_id: "a1", owner_name: "Security", scope: "full", status: "completed",
  error: null, started_at: "2026-12-01T10:00:00.000Z", finished_at: "2026-12-01T10:01:00.000Z", agent_id: "a1",
  agent_version: 7, skill_version: null, provider: "openai", model: "gpt", dataset_version: 1,
  recall: 0.8, precision: 0.5, citation_accuracy: 1, invalid_citations: 0, unlabeled: 0,
  cases_passed: 4, cases_total: 5, errored: 0, duration_ms: 1000, cost_usd: 0.0123, ...o,
});

export const runDetail = (o: Partial<EvalRunDetail> = {}): EvalRunDetail => ({
  ...run(), cases: [],
  config: { provider: "openai", model: "gpt", system_prompt: "rule one", strategy: "single-pass", ci_fail_on: "critical", repo_intel: true, skills: [] },
  ...o,
});

export const dashboard = (o: Partial<EvalDashboard> = {}): EvalDashboard => ({
  owner_kind: "agent", owner_id: "a1", owner_name: "Security", model: "gpt", runs_total: 2, dataset_version: 1, cases_total: 5,
  current: { recall: 0.8, precision: 0.5, citation_accuracy: 1, traces_passed: 4, traces_total: 5, cost_usd: null },
  delta: { recall: 4, precision: -2, citation_accuracy: 0 },
  trend: [], recent_runs: [run()], alert: null, ...o,
});

export function renderWithProviders(ui: React.ReactElement): RenderResult {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ eval: evalMessages }}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}
