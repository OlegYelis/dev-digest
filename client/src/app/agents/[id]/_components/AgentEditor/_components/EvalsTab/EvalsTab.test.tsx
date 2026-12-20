import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import evalMessages from "../../../../../../../../messages/en/eval.json";
import common from "../../../../../../../../messages/en/common.json";
import { EvalsTab } from "./EvalsTab";

let dashboard: Record<string, unknown>;

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const body = String(url).includes("/eval/dashboard/") ? dashboard : [];
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ eval: evalMessages, common }}>
        <EvalsTab agentId="ag1" agentName="Reviewer" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const base = { recent_runs: [], trend: [], runs_total: 1, dataset_version: 1, cases_total: 0, model: "m", owner_name: "Reviewer" };

describe("agent EvalsTab", () => {
  it("shows header, dashboard link, metric values with deltas and traces passed", async () => {
    dashboard = {
      ...base,
      current: { recall: 0.82, precision: 0.7, citation_accuracy: 0.9, traces_passed: 5, traces_total: 8, cost_usd: null },
      delta: { recall: 4, precision: -2, citation_accuracy: null },
    };
    mount();
    // header part of R7 and link target /eval/<id>
    expect(screen.getByText("EVAL METRICS")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View full dashboard →" })).toHaveAttribute("href", "/eval/ag1");
    await waitFor(() => expect(screen.getByText("5/8")).toBeInTheDocument());
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("▲4pt")).toBeInTheDocument();
    expect(screen.getByText("▼2pt")).toBeInTheDocument();
  });

  it("shows an em dash for null metrics", async () => {
    dashboard = {
      ...base,
      current: { recall: null, precision: null, citation_accuracy: null, traces_passed: 0, traces_total: 0, cost_usd: null },
      delta: { recall: null, precision: null, citation_accuracy: null },
    };
    mount();
    await waitFor(() => expect(screen.getByText("0/0")).toBeInTheDocument());
    expect(screen.getAllByText("—")).toHaveLength(3);
  });
});
