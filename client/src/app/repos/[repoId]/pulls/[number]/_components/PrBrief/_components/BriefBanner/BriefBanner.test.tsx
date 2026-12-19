import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrBriefRecord, ReviewRecord } from "@devdigest/shared";
import brief from "../../../../../../../../../../messages/en/brief.json";
import prReview from "../../../../../../../../../../messages/en/prReview.json";
import { BriefBanner } from "./BriefBanner";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const REC = {
  pr_id: "p1",
  summary: "Adds rate limiting <b>safely</b>.",
  risks: { risks: [] },
  review_focus: [],
  head_sha: "a",
  generated_at: "2026-01-01T00:00:00Z",
  provider: "x",
  model: "m",
  missing: [],
  stale: false,
} as PrBriefRecord;

const REVIEW = {
  id: "r1",
  pr_id: "p1",
  kind: "review",
  verdict: "request_changes",
  summary: "review summary",
  score: 61,
  created_at: "2026-01-02T00:00:00Z",
  findings: [
    { severity: "CRITICAL", dismissed_at: null },
    { severity: "CRITICAL", dismissed_at: "2026-01-03" },
    { severity: "LOW", dismissed_at: null },
  ],
} as unknown as ReviewRecord;

type Props = Partial<React.ComponentProps<typeof BriefBanner>>;

function renderBanner(props: Props = {}, reviews: ReviewRecord[] = []) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(reviews), { status: 200, headers: { "content-type": "application/json" } })),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const onGenerate = vi.fn();
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ brief, prReview }}>
        <BriefBanner
          prId="p1"
          brief={null}
          isLoading={false}
          isError={false}
          isPending={false}
          onGenerate={onGenerate}
          {...props}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return onGenerate;
}

describe("BriefBanner", () => {
  it("no brief -> Generate button (AC-23/24)", () => {
    const onGenerate = renderBanner();
    fireEvent.click(screen.getByRole("button", { name: "Generate brief" }));
    expect(onGenerate).toHaveBeenCalledOnce();
  });

  it("GET error -> unavailable + hint + button (AC-36)", () => {
    renderBanner({ isError: true });
    expect(screen.getByText("Brief not available yet.")).toBeInTheDocument();
    expect(screen.getByText("Run a review or open the PR to compute it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Generate brief" })).toBeEnabled();
  });

  it("pending without a brief -> skeleton and a disabled generating button (AC-24, AC-45)", () => {
    renderBanner({ isPending: true });
    expect(screen.getByRole("button", { name: "Generating…" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Generate brief" })).toBeNull();
  });

  it("brief -> plain-text summary + refresh icon button; pending disables it (AC-25, FM4)", () => {
    const onGenerate = renderBanner({ brief: REC });
    expect(screen.getByText("Adds rate limiting <b>safely</b>.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh brief" }));
    expect(onGenerate).toHaveBeenCalledOnce();
  });

  it("refresh is disabled while pending", () => {
    renderBanner({ brief: REC, isPending: true });
    expect(screen.getByRole("button", { name: "Refresh brief" })).toBeDisabled();
  });

  it("stale badge and missing-inputs line (AC-32, AC-34)", () => {
    renderBanner({
      brief: { ...REC, stale: true, missing: [{ input: "issue", ref: "#12", reason: "timeout" }, { input: "blast", reason: "no_data" }] },
    });
    expect(screen.getByText("Outdated — PR updated")).toBeInTheDocument();
    expect(screen.getByText("Generated without: Issue #12 (timed out), Blast radius (no index)")).toBeInTheDocument();
  });

  it("no stale / missing -> neither shown", () => {
    renderBanner({ brief: REC });
    expect(screen.queryByText(/Generated without/)).toBeNull();
    expect(screen.queryByText("Outdated — PR updated")).toBeNull();
  });

  it("inline error from the failed POST (AC-35)", () => {
    renderBanner({ error: new Error("rate limited") });
    expect(screen.getByText("Could not generate the brief: rate limited")).toBeInTheDocument();
  });

  it("with a review -> VerdictBanner with the brief summary, counts, blockers, score (AC-41)", async () => {
    renderBanner({ brief: REC }, [REVIEW]);
    expect(await screen.findByText("Request changes")).toBeInTheDocument();
    expect(screen.getByText(/3 findings · 1 blockers/)).toBeInTheDocument();
    expect(screen.getByText("Adds rate limiting <b>safely</b>.")).toBeInTheDocument();
    expect(screen.queryByText("review summary")).toBeNull();
    expect(screen.getByText("PR SCORE")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Refresh brief" })).toBeEnabled());
  });
});
