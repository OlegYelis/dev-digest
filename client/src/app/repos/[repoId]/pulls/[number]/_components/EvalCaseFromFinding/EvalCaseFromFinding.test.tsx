import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import evalMessages from "../../../../../../../../messages/en/eval.json";
import common from "../../../../../../../../messages/en/common.json";
import { EvalCaseFromFinding } from "./EvalCaseFromFinding";

const DIFF = "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,2 @@\n keep\n+added";
const INPUT = {
  owner_kind: "agent",
  owner_id: "ag1",
  name: "finding-slug",
  input_diff: DIFF,
  input_meta: { pr_title: "T", source_finding_id: "f1" },
  expected_output: [{ expectation: "must_find", file: "src/a.ts", start_line: 2 }],
};

let calls: Array<{ method: string; url: string }>;
let responses: Record<string, { status: number; body: unknown }>;

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url });
      const key = Object.keys(responses).find((k) => url.includes(k))!;
      const r = responses[key]!;
      return new Response(JSON.stringify(r.body), { status: r.status, headers: { "content-type": "application/json" } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount() {
  const onClose = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ eval: evalMessages, common }}>
        <EvalCaseFromFinding findingId="f1" agentName="Reviewer" onClose={onClose} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

describe("EvalCaseFromFinding", () => {
  // R2: modal prefilled from the draft; Cancel persists nothing.
  it("prefills the modal from the draft and Cancel sends no write", async () => {
    responses = { "eval-case-draft": { status: 200, body: { existing_case_id: null, input: INPUT } } };
    const { onClose } = mount();
    expect(await screen.findByDisplayValue("finding-slug")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });

  // R4: an existing case id opens edit mode with that case (GET case).
  it("opens the existing case for editing", async () => {
    responses = {
      "eval-case-draft": { status: 200, body: { existing_case_id: "c9", input: INPUT } },
      "/eval-cases/c9": { status: 200, body: { ...INPUT, id: "c9", name: "saved-case", revision: 1, status: "never_run", expected_count: 1, got_count: null, last_result: null } },
    };
    mount();
    expect(await screen.findByDisplayValue("saved-case")).toBeInTheDocument();
    expect(calls.some((c) => c.url.endsWith("/eval-cases/c9"))).toBe(true);
  });

  // R6: API error shown, Save disabled.
  it("shows the API error and disables Save", async () => {
    responses = { "eval-case-draft": { status: 422, body: { error: { code: "eval_case_diff_unavailable", message: "Diff is unavailable" } } } };
    mount();
    await waitFor(() => expect(screen.getByText(/Diff is unavailable/)).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });
});
