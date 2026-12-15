import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { PrBriefRecord } from "@devdigest/shared";
import brief from "../../../../../../../../messages/en/brief.json";
import prReview from "../../../../../../../../messages/en/prReview.json";
import { OverviewTab } from "./OverviewTab";

vi.mock("../BlastRadiusCard", () => ({ BlastRadiusCard: () => <div data-testid="blast" /> }));
vi.mock("../HistoryAccordion", () => ({ HistoryAccordion: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const BRIEF = {
  pr_id: "p1",
  summary: "Adds rate limiting.",
  risks: { risks: [{ kind: "security", title: "Auth surface", explanation: "e", severity: "high", file_refs: ["src/rl.ts:12"] }] },
  review_focus: [{ file: "src/a.ts", line: 12, reason: "check this" }],
  head_sha: "a",
  generated_at: "2026-01-01T00:00:00Z",
  provider: "x",
  model: "m",
  missing: [],
  stale: false,
} as PrBriefRecord;

const INTENT = {
  pr_id: "p1",
  intent: "Add rate limiting",
  in_scope: [],
  out_of_scope: [],
  risk_areas: [{ label: "legacy chip", kind: "security" }],
  head_sha: "a",
  stale: false,
  confidence: "high",
  sources: [],
  provider: "x",
  model: "m",
  detected_at: "2026-01-01T00:00:00Z",
};

function setup(opts: { brief?: () => Response | Promise<Response>; post?: () => Promise<Response> } = {}) {
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/brief")) {
      if (init?.method === "POST") return opts.post!();
      return opts.brief ? opts.brief() : json(null);
    }
    if (u.endsWith("/intent")) return json(INTENT);
    return json([]);
  });
  vi.stubGlobal("fetch", fn);
  const onOpenTarget = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const r = render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ brief, prReview }}>
        <OverviewTab
          prId="p1"
          prBody="The description"
          repoId="r1"
          repoFullName="o/r"
          headSha="a"
          onOpenTarget={onOpenTarget}
        />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { fn, onOpenTarget, ...r };
}

describe("OverviewTab", () => {
  it("brief: PR BRIEF label, banner -> intent/blast -> focus -> description; slot replaces chips (AC-17/22/27)", async () => {
    const { container } = setup({ brief: () => new Response(JSON.stringify(BRIEF), { status: 200, headers: { "content-type": "application/json" } }) });
    await screen.findByText("Adds rate limiting.");
    expect(await screen.findByText("Auth surface")).toBeInTheDocument();
    expect(screen.getByText("PR Brief")).toBeInTheDocument();
    expect(screen.queryByText("legacy chip")).toBeNull();
    const order = ["Adds rate limiting.", "“Add rate limiting”", "check this", "The description"].map((t) => {
      const el = screen.getByText((c) => c.includes(t));
      return container.innerHTML.indexOf(el.outerHTML);
    });
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(screen.getByText("1", { selector: "span" })).toBeInTheDocument(); // focus count badge
  });

  it("click on a focus item -> onOpenTarget(path, line) (AC-37)", async () => {
    const { onOpenTarget } = setup({ brief: () => new Response(JSON.stringify(BRIEF), { status: 200, headers: { "content-type": "application/json" } }) });
    fireEvent.click(await screen.findByRole("button", { name: /src\/a\.ts:12/ }));
    expect(onOpenTarget).toHaveBeenCalledWith("src/a.ts", 12);
  });

  it("no brief: Generate button, no focus card, intent chips kept (AC-23); mount does GET only (AC-33)", async () => {
    const { fn } = setup();
    expect(await screen.findByRole("button", { name: /Generate/ })).toBeInTheDocument();
    expect(await screen.findByText("legacy chip")).toBeInTheDocument();
    expect(screen.queryByText(/read these first/i)).toBeNull();
    expect(fn.mock.calls.every(([, i]) => (i?.method ?? "GET") === "GET")).toBe(true);
  });

  it("GET 500: unavailable, no brief cards, Intent card still loads (AC-36)", async () => {
    setup({ brief: () => new Response("{}", { status: 500, headers: { "content-type": "application/json" } }) });
    expect(await screen.findByText("“Add rate limiting”")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText(/read these first/i)).toBeNull());
    expect(screen.queryByText("Auth surface")).toBeNull();
  });

  it("generating: skeletons in summary, risks and focus positions (AC-45)", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const { container } = setup({
      post: async () => {
        await gate;
        return new Response(JSON.stringify(BRIEF), { status: 200, headers: { "content-type": "application/json" } });
      },
    });
    await screen.findByText("“Add rate limiting”");
    fireEvent.click(await screen.findByRole("button", { name: /Generate/ }));
    await waitFor(() => expect(container.querySelectorAll(".skeleton")).toHaveLength(3));
    release();
    expect(await screen.findByText("Adds rate limiting.")).toBeInTheDocument();
  });
});
