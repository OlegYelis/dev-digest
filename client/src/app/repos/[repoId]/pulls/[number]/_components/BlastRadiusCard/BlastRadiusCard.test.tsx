import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BlastRadius } from "@devdigest/shared";
import blast from "../../../../../../../../messages/en/blast.json";
import brief from "../../../../../../../../messages/en/brief.json";
import { BlastRadiusCard } from "./BlastRadiusCard";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const DATA: BlastRadius = {
  changed_symbols: [
    { name: "rateLimit", file: "src/rl.ts", kind: "function" },
    { name: "bucketKey", file: "src/rl.ts", kind: "function" },
  ],
  downstream: [
    {
      symbol: "rateLimit",
      callers: [{ name: "handler", file: "src/a.ts", line: 23, endpoints: ["GET /api/a"] }],
      endpoints_affected: ["GET /api/a"],
      crons_affected: ["nightly"],
    },
    {
      symbol: "bucketKey",
      callers: [{ name: "other", file: "src/b.ts", line: 7 }],
      endpoints_affected: [],
      crons_affected: [],
    },
  ],
  summary: "s",
  stats: { symbols: 2, callers: 2, endpoints: 1, crons: 1 },
};

function stub(get: () => { status?: number; body: unknown }, post?: () => Promise<Response>) {
  const fn = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === "POST" && post) return post();
    const { status = 200, body } = get();
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

function renderCard(repoFullName: string | null = "o/r", children?: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ blast, brief }}>
        <BlastRadiusCard prId="p1" repoId="r1" repoFullName={repoFullName} headSha="abc">{children}</BlastRadiusCard>
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("BlastRadiusCard", () => {
  it("renders stats, tree, links, badges, expand, graph toggle", async () => {
    stub(() => ({ body: DATA }));
    renderCard();
    expect(await screen.findByText("cron/jobs")).toBeInTheDocument();
    expect(screen.getByText("Blast radius")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "src/a.ts:23" });
    expect(link).toHaveAttribute("href", "https://github.com/o/r/blob/abc/src/a.ts#L23");
    expect(link).toHaveAttribute("target", "_blank");
    expect(screen.getByText("GET /api/a")).toBeInTheDocument();
    expect(screen.getByText("nightly")).toBeInTheDocument();
    expect(screen.queryByText("src/b.ts:7")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /bucketKey\(\)/ }));
    expect(screen.getByText("src/b.ts:7")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "graph" }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("img", { name: "Blast radius graph" })).toBeInTheDocument();
    expect(within(dialog).getByText("2 symbols")).toBeInTheDocument();
    expect(within(dialog).getByText("2 callers")).toBeInTheDocument();
    expect(within(dialog).getByText("1 endpoint")).toBeInTheDocument();
    expect(within(dialog).getByText("0 crons")).toBeInTheDocument();
    expect(within(dialog).getByText("cron / job")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "src/a.ts:23" })).toBeInTheDocument(); // Tree stays on the card
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("links use index_sha when present, else head_sha", async () => {
    stub(() => ({ body: { ...DATA, index_sha: "idx1" } }));
    renderCard();
    expect(await screen.findByRole("link", { name: "src/a.ts:23" })).toHaveAttribute(
      "href",
      "https://github.com/o/r/blob/idx1/src/a.ts#L23",
    );
  });

  it("no callers → noDownstream", async () => {
    stub(() => ({ body: { ...DATA, downstream: [], stats: { symbols: 2, callers: 0, endpoints: 0, crons: 0 } } }));
    renderCard();
    expect(await screen.findByText(/2 changed symbol\(s\), no downstream callers/)).toBeInTheDocument();
  });

  it("degraded → note, no badges, flat endpoint count in stats; no Resync when not degraded", async () => {
    stub(() => ({
      body: {
        ...DATA,
        downstream: [{ ...DATA.downstream[0], endpoints_affected: [], crons_affected: [] }],
        stats: { symbols: 2, callers: 1, endpoints: 3, crons: 0 },
        degraded: true,
        reason: "no_data",
      },
    }));
    renderCard();
    expect(await screen.findByText(/Repo index incomplete/)).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.queryByText("GET /api/a")).toBeNull();
  });

  it("not degraded → no Resync button", async () => {
    stub(() => ({ body: DATA }));
    renderCard();
    await screen.findByText("src/a.ts:23");
    expect(screen.queryByRole("button", { name: /Resync/ })).toBeNull();
  });

  it("repoFullName null → text, no links", async () => {
    stub(() => ({ body: DATA }));
    renderCard(null);
    expect(await screen.findByText("src/a.ts:23")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("500 → error text", async () => {
    stub(() => ({ status: 500, body: { error: "boom" } }));
    renderCard();
    expect(await screen.findByText("Could not load the blast radius.")).toBeInTheDocument();
  });

  it("children render after the divider even when blast fails", async () => {
    stub(() => ({ status: 500, body: { error: "boom" } }));
    renderCard("o/r", <p>x</p>);
    expect(await screen.findByText("Could not load the blast radius.")).toBeInTheDocument();
    expect(screen.getByText("x")).toBeInTheDocument();
  });

  it("degraded → Resync posts and is disabled while pending", async () => {
    let release!: () => void;
    const fn = stub(
      () => ({ body: { ...DATA, degraded: true, reason: "no_data" } }),
      () =>
        new Promise<Response>((res) => {
          release = () => res(new Response(JSON.stringify({ status: "ok" }), { status: 202 }));
        }),
    );
    renderCard();
    fireEvent.click(await screen.findByRole("button", { name: "Resync index" }));
    const pending = await screen.findByRole("button", { name: /Resyncing/ });
    expect(pending).toBeDisabled();
    expect(fn.mock.calls.some(([u, i]) => String(u).endsWith("/repos/r1/resync") && i?.method === "POST")).toBe(true);
    release();
    await waitFor(() => expect(screen.getByRole("button", { name: "Resync index" })).toBeEnabled());
  });
});
