import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrIntentRecord } from "@devdigest/shared";
import brief from "../../../../../../../../messages/en/brief.json";
import { IntentCard } from "./IntentCard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REC: PrIntentRecord = {
  pr_id: "p1",
  intent: "Add rate limiting",
  in_scope: ["limiter middleware"],
  out_of_scope: ["billing"],
  risk_areas: [{ label: "auth bypass", kind: "security" }],
  head_sha: "a",
  stale: false,
  confidence: "high",
  sources: [{ kind: "pr_title", ref: "title", status: "used" }],
  provider: "openrouter",
  model: "m",
  detected_at: "2026-01-01T00:00:00Z",
};

function stub(get: () => unknown, post?: () => unknown) {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    const json = init?.method === "POST" ? post?.() : get();
    return new Response(JSON.stringify(json), { status: 200, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderCard(riskAreas?: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <IntentCard prId="p1" riskAreas={riskAreas} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("IntentCard", () => {
  it("renders intent, scope lists and risk chips; re-detect shows the new intent", async () => {
    let posted = false;
    const fetch = stub(() => REC, () => {
      posted = true;
      return { ...REC, intent: "Add throttling" };
    });
    renderCard();
    expect(await screen.findByText("“Add rate limiting”")).toBeInTheDocument();
    expect(screen.getByText("limiter middleware")).toBeInTheDocument();
    expect(screen.getByText("billing")).toBeInTheDocument();
    expect(screen.getByText("auth bypass")).toBeInTheDocument();
    expect(screen.getByText("Risk areas")).toBeInTheDocument();
    expect(screen.queryByText("Low confidence")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Re-detect/ }));
    expect(await screen.findByText("“Add throttling”")).toBeInTheDocument();
    expect(posted).toBe(true);
    expect(fetch.mock.calls.some(([u, i]) => String(u).endsWith("/pulls/p1/intent/detect") && i?.method === "POST")).toBe(true);
  });

  it("hides the risk section when there are no risk areas", async () => {
    stub(() => ({ ...REC, risk_areas: [] }));
    renderCard();
    await screen.findByText("“Add rate limiting”");
    expect(screen.queryByText("Risk areas")).toBeNull();
  });

  it("riskAreas slot replaces the chip list and still renders when there is no intent (AC-17)", async () => {
    stub(() => REC);
    renderCard(<div>BRIEF RISKS</div>);
    await screen.findByText("“Add rate limiting”");
    expect(screen.getByText("BRIEF RISKS")).toBeInTheDocument();
    expect(screen.queryByText("auth bypass")).toBeNull();
    cleanup();
    stub(() => null);
    renderCard(<div>BRIEF RISKS</div>);
    expect(await screen.findByText(/has not been detected/)).toBeInTheDocument();
    expect(screen.getByText("BRIEF RISKS")).toBeInTheDocument();
  });

  it("null → empty state with a Detect button", async () => {
    stub(() => null);
    renderCard();
    expect(await screen.findByText(/has not been detected/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Detect intent/ })).toBeInTheDocument();
  });

  it("low confidence + unavailable source + stale → badges and missing-context line", async () => {
    stub(() => ({
      ...REC,
      confidence: "low",
      stale: true,
      sources: [{ kind: "issue", ref: "acme/x#12", status: "unavailable" }],
    }));
    renderCard();
    expect(await screen.findByText("Low confidence")).toBeInTheDocument();
    expect(screen.getByText("Outdated — PR updated")).toBeInTheDocument();
    expect(screen.getByText("Missing context: acme/x#12")).toBeInTheDocument();
  });

  it("empty PR description is called out", async () => {
    stub(() => ({ ...REC, confidence: "low", sources: [{ kind: "pr_body", ref: "body", status: "skipped" }] }));
    renderCard();
    await waitFor(() => expect(screen.getByText("PR description is empty")).toBeInTheDocument());
  });
});
