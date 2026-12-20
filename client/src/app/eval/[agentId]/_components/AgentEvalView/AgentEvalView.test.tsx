import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { mockFetch, calls } from "@/app/skills/testUtils";
import { dashboard, renderWithProviders, run } from "../../_fixtures";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useParams: () => ({ agentId: "a1" }), useRouter: () => ({ push }) }));
vi.mock("@/components/app-shell", () => ({ AppShell: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("../TrendChart", () => ({ TrendChart: () => <div data-testid="trend" /> }));
import { AgentEvalView } from "./AgentEvalView";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
});

const agent = { id: "a1", name: "Security", description: "", provider: "openai", model: "gpt", system_prompt: "", enabled: true, version: 7 };
const base = (d = dashboard()) => ({
  "GET /agents/a1": () => ({ json: agent }),
  "GET /agents": () => ({ json: [agent, { ...agent, id: "a2", name: "Style" }] }),
  "GET /eval/dashboard/agents/a1": () => ({ json: d }),
});

describe("AgentEvalView", () => {
  it("shows header, subtitle, three metric cards with deltas, the trend and the runs table", async () => {
    mockFetch(base(dashboard({ trend: [{ run_id: "r1", ran_at: "2026-12-01T10:00:00.000Z", model: "gpt", agent_version: 7, dataset_version: 1, trials: 5, recall: 0.8, precision: 0.5, citation_accuracy: 1, pass_rate: 0.8, cost_usd: null }] })));
    renderWithProviders(<AgentEvalView />);
    expect(await screen.findByText("Regression harness · 2 runs on the 5-trace gold set")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /All agents/ })).toHaveAttribute("href", "/eval");
    expect(screen.getByText("▲4pt")).toBeInTheDocument();
    expect(screen.getByText("▼2pt")).toBeInTheDocument();
    expect(screen.getByText("RECALL")).toBeInTheDocument();
    expect(screen.getByTestId("trend")).toBeInTheDocument();
    expect(screen.getByText("v7")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("precision drop shows the regression banner", async () => {
    mockFetch(base(dashboard({ alert: { metric: "precision", drop_pts: 2, agent_version: 7 } })));
    renderWithProviders(<AgentEvalView />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Precision dipped 2pts on v7");
  });

  it("window selector refetches with the chosen days (default 30)", async () => {
    const fetch = mockFetch(base());
    renderWithProviders(<AgentEvalView />);
    await screen.findByText("RECALL");
    expect(fetch.mock.calls.some(([u]) => String(u).includes("/eval/dashboard/agents/a1?days=30"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Time window" }));
    fireEvent.click(await screen.findByRole("button", { name: "7 days" }));
    await waitFor(() => expect(fetch.mock.calls.some(([u]) => String(u).includes("days=7"))).toBe(true));
  });

  it("agent selector navigates to the chosen agent", async () => {
    mockFetch(base());
    renderWithProviders(<AgentEvalView />);
    await screen.findByText("RECALL");
    fireEvent.click(screen.getByRole("button", { name: "Agent" }));
    fireEvent.click(await screen.findByRole("button", { name: "Style" }));
    expect(push).toHaveBeenCalledWith("/eval/a2");
  });

  it("Run eval is disabled with 0 cases and starts a run otherwise", async () => {
    mockFetch(base(dashboard({ cases_total: 0 })));
    renderWithProviders(<AgentEvalView />);
    await screen.findByText("RECALL");
    expect(screen.getByRole("button", { name: "Run eval" })).toBeDisabled();
    cleanup();
    const fetch = mockFetch({ ...base(), "POST /agents/a1/eval-runs": () => ({ json: { run_id: "r9" } }) });
    renderWithProviders(<AgentEvalView />);
    const btn = await screen.findByRole("button", { name: "Run eval" });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    await waitFor(() => expect(calls(fetch)).toContain("POST /agents/a1/eval-runs"));
  });

  it("selecting two runs opens Compare", async () => {
    mockFetch({
      ...base(dashboard({ recent_runs: [run({ id: "r1" }), run({ id: "r2", agent_version: 6 })] })),
      "GET /eval-runs/r1": () => ({ status: 404, json: {} }),
      "GET /eval-runs/r2": () => ({ status: 404, json: {} }),
    });
    renderWithProviders(<AgentEvalView />);
    await screen.findByText("RECALL");
    const boxes = screen.getAllByRole("checkbox");
    fireEvent.click(boxes[0]!);
    fireEvent.click(boxes[1]!);
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });
});
