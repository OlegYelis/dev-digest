import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import evalMessages from "../../../messages/en/eval.json";
import common from "../../../messages/en/common.json";
import { EvalCasesPanel, type EvalCasesPanelProps } from "./EvalCasesPanel";

const base = { owner_kind: "agent", owner_id: "ag1", input_diff: "", input_files: null, input_meta: null, notes: null, revision: 1 };
const CASES = [
  { ...base, id: "c1", name: "passed-case", expected_output: [{ expectation: "must_find", file: "a.ts", start_line: 1, severity: "CRITICAL", category: "security" }], status: "passed", expected_count: 1, got_count: 1, last_result: null },
  { ...base, id: "c2", name: "failed-case", expected_output: [{ expectation: "must_find", file: "a.ts", start_line: 1, severity: "WARNING", category: "bug" }, { expectation: "must_find", file: "b.ts", start_line: 1 }], status: "failed", expected_count: 2, got_count: 1, last_result: null },
  { ...base, id: "c3", name: "never-case", expected_output: [], status: "never_run", expected_count: 0, got_count: null, last_result: null },
];

let calls: Array<{ method: string; url: string; body: unknown }>;
let list: unknown[];

beforeEach(() => {
  calls = [];
  list = CASES;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const body = method === "GET" ? list : { ok: true, run_id: "r1" };
      return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(props: Partial<EvalCasesPanelProps> = {}) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ eval: evalMessages, common }}>
        <EvalCasesPanel ownerKind="agent" ownerId="ag1" ownerName="Reviewer" {...props} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("EvalCasesPanel", () => {
  it("renders passed, failed and never-run rows with chips and the passing badge", async () => {
    mount();
    // Expected: 1 of 3 passing; each row shows its count text and chip; the empty case shows "empty []".
    expect(await screen.findByText("passed-case")).toBeInTheDocument();
    expect(screen.getByText("1 / 3 passing")).toBeInTheDocument();
    expect(screen.getByText("expected 2 findings, got 1")).toBeInTheDocument();
    expect(screen.getByText("expected 1 finding, got 1")).toBeInTheDocument();
    expect(screen.getByText("never run")).toBeInTheDocument();
    expect(screen.getByText("CRITICAL · security")).toBeInTheDocument();
    expect(screen.getByText("empty []")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Run" })).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "Edit" })).toHaveLength(3);
  });

  it("disables both Run buttons with no cases", async () => {
    list = [];
    mount();
    // Expected: empty text shown, Run all evals disabled.
    await screen.findByText(/No eval cases yet/);
    expect(screen.getByRole("button", { name: "Run all evals" })).toBeDisabled();
  });

  it("disables Run buttons and shows the reason when runDisabledReason is set", async () => {
    mount({ runDisabledReason: "No host agent" });
    await screen.findByText("passed-case");
    // Expected: every run control disabled, tooltip carries the reason.
    expect(screen.getByRole("button", { name: "Run all evals" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Run all evals" })).toHaveAttribute("title", "No host agent");
    for (const b of screen.getAllByRole("button", { name: "Run" })) expect(b).toBeDisabled();
  });

  it("starts a single-case run from a row", async () => {
    mount();
    await screen.findByText("passed-case");
    fireEvent.click(screen.getAllByRole("button", { name: "Run" })[1]!);
    // Expected: POST to the agent eval-runs endpoint with that case id.
    await waitFor(() => expect(calls.find((c) => c.method === "POST")).toBeTruthy());
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.url).toContain("/agents/ag1/eval-runs");
    expect(post.body).toEqual({ case_id: "c2" });
  });

  it("confirms before DELETE and sends the request", async () => {
    mount();
    await screen.findByText("passed-case");
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" })[0]!);
    // Expected: nothing deleted until the dialog is confirmed.
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await screen.findByText("Delete eval case?");
    // The portaled dialog comes last in the DOM; its confirm button is the last "Delete".
    fireEvent.click(screen.getAllByRole("button", { name: "Delete" }).at(-1)!);
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/eval-cases/c1"))).toBe(true));
  });
});
