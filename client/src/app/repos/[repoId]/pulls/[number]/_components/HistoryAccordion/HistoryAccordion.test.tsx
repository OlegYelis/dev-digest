import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrHistory } from "@devdigest/shared";
import brief from "../../../../../../../../messages/en/brief.json";
import { HistoryAccordion } from "./HistoryAccordion";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HISTORY: PrHistory = {
  history: [
    { pr_number: 401, title: "Introduce public API namespace", merged_at: "2026-03-18T10:00:00Z", author: "deepak.r", files_overlap: ["src/server.ts"], notes: "Original `/api/public/*` split-out." },
    { pr_number: 356, title: "Add ioredis client", merged_at: "2026-02-02T10:00:00Z", author: "marisa.koch", files_overlap: ["package.json"], notes: "Redis lives here." },
    { pr_number: 288, title: "Webhook forwarding", merged_at: "2025-12-11T10:00:00Z", author: "tomek.w", files_overlap: ["src/w.ts"], notes: "Last change." },
  ],
};

function stub(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })));
}

function renderIt() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ brief }}>
        <HistoryAccordion prId="p1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("HistoryAccordion", () => {
  it("collapsed by default; toggles rows; only the header is a control", async () => {
    stub(200, HISTORY);
    renderIt();
    expect(await screen.findByText("3")).toBeInTheDocument();
    expect(screen.getByText("Prior PRs touching these files")).toBeInTheDocument();
    expect(screen.queryByText("#401")).toBeNull();
    const header = screen.getByRole("button");
    expect(header).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(header);
    expect(header).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("#401")).toBeInTheDocument();
    expect(screen.getByText("Introduce public API namespace")).toBeInTheDocument();
    expect(screen.getByText(/deepak\.r/)).toBeInTheDocument();
    expect(screen.getByText(/2026-03-18/)).toBeInTheDocument();
    expect(screen.getByText("/api/public/*")).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("link")).toBeNull();
    fireEvent.click(header);
    expect(screen.queryByText("#401")).toBeNull();
  });

  it("empty → badge 0 and noHistory", async () => {
    stub(200, { history: [] });
    renderIt();
    expect(await screen.findByText("0")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button"));
    expect(screen.getByText("No prior PRs overlap these files.")).toBeInTheDocument();
  });

  it("github_not_configured → noToken", async () => {
    stub(503, { error: { code: "github_not_configured", message: "x" } });
    renderIt();
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText("Add a GitHub token in Settings to see prior PRs.")).toBeInTheDocument();
  });

  it("other error → error text", async () => {
    stub(502, { error: { code: "external_service_error", message: "x" } });
    renderIt();
    fireEvent.click(screen.getByRole("button"));
    expect(await screen.findByText("Could not load prior PRs from GitHub.")).toBeInTheDocument();
  });
});
