import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EvalRunSummary } from "@devdigest/shared";
import evalMessages from "../../../../../messages/en/eval.json";
import { mockFetch, calls } from "@/app/skills/testUtils";
import { EvalDashboardView } from "./EvalDashboardView";

vi.mock("@/components/app-shell", () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const run = (o: Partial<EvalRunSummary>): EvalRunSummary => ({
  id: "r1", owner_kind: "agent", owner_id: "a1", owner_name: "Security", scope: "full", status: "completed",
  error: null, started_at: "2026-12-01T10:00:00.000Z", finished_at: "2026-12-01T10:01:00.000Z", agent_id: "a1",
  agent_version: 3, skill_version: null, provider: "openai", model: "gpt", dataset_version: 1,
  recall: 0.83, precision: 0.5, citation_accuracy: 1, invalid_citations: 0, unlabeled: 0,
  cases_passed: 4, cases_total: 5, errored: 0, duration_ms: 1000, cost_usd: null, ...o,
});

const agent = (id: string, name: string, last_run: EvalRunSummary | null, enabled = true) => ({
  agent_id: id, name, model: "gpt", enabled, last_run, recall_trend: [0.5, 0.8],
});

function renderView() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" timeZone="UTC" messages={{ eval: evalMessages }}>
        <EvalDashboardView />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("EvalDashboardView", () => {
  it("lists agents (disabled too), skill runs by skill name, and status cells in place of metrics", async () => {
    mockFetch({
      "GET /eval/dashboard": () => ({
        json: {
          agents: [
            agent("a1", "Security", run({})),
            agent("a2", "Style", run({ id: "r2", owner_id: "a2", status: "running", recall: null, precision: null, citation_accuracy: null }), false),
            agent("a3", "Perf", null),
          ],
          recent_runs: [
            run({ id: "r3", owner_kind: "skill", owner_id: "s1", owner_name: "onion-architecture", agent_id: "a1", skill_version: 2 }),
            run({ id: "r4", status: "failed", recall: null, precision: null, citation_accuracy: null }),
            run({ id: "r5", status: "queued", recall: null, precision: null, citation_accuracy: null }),
            run({ id: "r6", status: "partial", recall: 0.4 }),
          ],
        },
      }),
    });
    renderView();
    // Every agent is linked to its dashboard, including the disabled one.
    expect(await screen.findByRole("link", { name: "Security" })).toHaveAttribute("href", "/eval/a1");
    expect(screen.getByRole("link", { name: "Style" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Perf" })).toBeInTheDocument();
    // A skill run is named by the skill.
    expect(screen.getByText("onion-architecture")).toBeInTheDocument();
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Queued")).toBeInTheDocument();
    expect(screen.getAllByText("Partial").length).toBeGreaterThan(0);
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(screen.getAllByText("83%").length).toBeGreaterThan(0);
  });

  it("empty workspace: empty text and Run all agents disabled", async () => {
    mockFetch({ "GET /eval/dashboard": () => ({ json: { agents: [], recent_runs: [] } }) });
    renderView();
    expect(await screen.findByText(evalMessages.dashboard.noRuns)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run all agents" })).toBeDisabled();
  });

  it("agents with cases but no runs: Run all agents enabled", async () => {
    mockFetch({ "GET /eval/dashboard": () => ({ json: { agents: [agent("a1", "Security", null)], recent_runs: [] } }) });
    renderView();
    expect(await screen.findByText(evalMessages.dashboard.noRuns)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run all agents" })).toBeEnabled();
  });

  it("Run all agents shows started and skipped counts inline", async () => {
    const fetch = mockFetch({
      "GET /eval/dashboard": () => ({ json: { agents: [agent("a1", "Security", run({}))], recent_runs: [run({})] } }),
      "POST /eval-runs/run-all": () => ({
        json: {
          started: [{ run_id: "r9", owner_id: "a1" }],
          skipped: [{ owner_id: "a2", owner_name: "Style", reason: "no_cases" }, { owner_id: "a3", owner_name: "Perf", reason: "in_progress" }],
        },
      }),
    });
    renderView();
    const btn = await screen.findByRole("button", { name: "Run all agents" });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    expect(await screen.findByRole("status")).toHaveTextContent("1 run started · 2 skipped");
    expect(calls(fetch)).toContain("POST /eval-runs/run-all");
  });
});
