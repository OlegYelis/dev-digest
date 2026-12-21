import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { EvalCaseInput } from "@devdigest/shared";
import evalMessages from "../../../messages/en/eval.json";
import common from "../../../messages/en/common.json";
import { EvalCaseModal, type EvalCaseModalProps } from "./EvalCaseModal";

const DIFF = "--- a/src/a.ts\n+++ b/src/a.ts\n@@ -1,1 +1,2 @@\n keep\n+added";
const ITEM = { expectation: "must_find", file: "src/a.ts", start_line: 2 };

const base: EvalCaseInput = {
  owner_kind: "agent",
  owner_id: "ag1",
  name: "my-case",
  input_diff: DIFF,
  input_meta: { pr_title: "T" },
  expected_output: [ITEM],
};

let calls: Array<{ method: string; url: string; body: unknown }>;

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ method: init?.method ?? "GET", url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return new Response(JSON.stringify({ id: "c1", run_id: "r1" }), { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(props: Partial<EvalCaseModalProps> = {}) {
  const onClose = vi.fn();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ eval: evalMessages, common }}>
        <EvalCaseModal ownerKind="agent" ownerId="ag1" ownerName="Reviewer" initial={base} onClose={onClose} {...props} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
  return { onClose };
}

const editor = () => screen.getByRole("textbox", { name: "Expected output" });

describe("EvalCaseModal", () => {
  it("renders every control", () => {
    mount();
    // Expected: header, name, input tabs, JSON chip, skeleton, run-on-save, footer buttons.
    expect(screen.getByText("Eval case · my-case")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("my-case");
    for (const n of ["Diff", "Files", "PR meta", "Cancel", "Run case", "Save"])
      expect(screen.getByRole("button", { name: n })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Finding skeleton/ })).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Run on save" })).toBeInTheDocument();
    expect(screen.getByText("valid JSON")).toBeInTheDocument();
  });

  it("appends one skeleton item", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: /Finding skeleton/ }));
    // Expected: the list grows from 1 to 2 items.
    expect(JSON.parse((editor() as HTMLTextAreaElement).value)).toHaveLength(2);
  });

  it("disables Save and Run for malformed JSON", () => {
    mount();
    fireEvent.change(editor(), { target: { value: "[{" } });
    // Expected: chip says invalid JSON and both buttons are disabled.
    expect(screen.getByText("invalid JSON", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Run case" })).toBeDisabled();
  });

  it("shows the first message for start_line 0", () => {
    mount();
    fireEvent.change(editor(), { target: { value: JSON.stringify([{ ...ITEM, start_line: 0 }]) } });
    // Expected: the helper's message is visible and Save is disabled.
    expect(screen.getByText("item 1: start_line must be an integer >= 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("lists files and ranges on the Files tab", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "Files" }));
    // Expected: path with the added line.
    expect(screen.getByText("src/a.ts")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("disables Save when the name is empty", () => {
    mount({ initial: { ...base, name: "" } });
    // Expected: no name, no save.
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("shows the error and keeps Save disabled", () => {
    mount({ error: "The diff for this finding is unavailable" });
    // Expected: banner visible, Save and Run disabled (R6 client part).
    expect(screen.getByRole("alert")).toHaveTextContent("unavailable");
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Run case" })).toBeDisabled();
  });

  it("saves a pasted manual case without source_finding_id", async () => {
    const { onClose } = mount({ initial: undefined });
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "manual" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Diff" }), { target: { value: DIFF } });
    fireEvent.change(editor(), { target: { value: JSON.stringify([ITEM]) } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // Expected: one POST whose body has the diff + item and no source_finding_id.
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe("POST");
    const body = calls[0]!.body as EvalCaseInput;
    expect(body.input_diff).toBe(DIFF);
    expect(body.expected_output).toEqual([ITEM]);
    expect(JSON.stringify(body.input_meta)).not.toContain("source_finding_id");
  });

  it("Run case saves first (create), then starts a single-case run", async () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Run case" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // Expected: POST case, then POST eval-runs with case_id.
    expect(calls.map((c) => `${c.method} ${c.url.replace(/^https?:\/\/[^/]+/, "")}`)).toEqual([
      "POST /eval-cases",
      "POST /agents/ag1/eval-runs",
    ]);
    expect(calls[1]!.body).toEqual({ case_id: "c1" });
  });

  it("Save with Run on save in edit mode does PUT then the run", async () => {
    const { onClose } = mount({ caseId: "c1" });
    fireEvent.click(screen.getByRole("switch", { name: "Run on save" }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // Expected: PUT existing case, then the run.
    expect(calls.map((c) => c.method)).toEqual(["PUT", "POST"]);
    expect(calls[0]!.url).toContain("/eval-cases/c1");
  });

  it("Save without Run on save does not start a run", async () => {
    const { onClose } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // Expected: only the case POST.
    expect(calls).toHaveLength(1);
  });
});
