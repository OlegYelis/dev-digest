import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { RunTrace } from "@devdigest/shared";
import messages from "../../../../../../../../../../messages/en/runs.json";
import { TraceBody } from "./TraceBody";

afterEach(cleanup);

const SPECS = "### specs/a.md\nalpha\n### docs/b.md\nbeta"; // 37 chars -> ~10 tokens

function makeTrace(over: Partial<RunTrace> = {}): RunTrace {
  return {
    config: { agent: "Security", version: "1", provider: "openai", model: "gpt-4.1", pr: 1, source: "local" },
    stats: { duration_ms: 1000, tokens_in: 10, tokens_out: 5, findings: 0, grounding: "0/0 passed" },
    prompt_assembly: { system: "sys", skills: null, memory: null, specs: SPECS, user: "u" },
    tool_calls: [],
    raw_output: "",
    memory_pulled: [],
    specs_read: ["specs/a.md", "docs/b.md"],
    specs_missing: [],
    log: [],
    ...over,
  } as RunTrace;
}

function renderBody(trace: RunTrace) {
  return render(
    <NextIntlClientProvider locale="en" messages={{ runs: messages }}>
      <TraceBody trace={trace} findings={[]} />
    </NextIntlClientProvider>,
  );
}

describe("TraceBody project context", () => {
  it("omits the Specs skipped row when nothing was skipped", () => {
    renderBody(makeTrace());
    expect(screen.queryByText("Specs skipped")).not.toBeInTheDocument();
  });

  it("shows the Specs skipped row with the skipped paths", () => {
    renderBody(makeTrace({ specs_missing: ["specs/gone.md (not found)"] }));
    expect(screen.getByText("Specs skipped")).toBeInTheDocument();
    expect(screen.getByText("specs/gone.md (not found)")).toBeInTheDocument();
  });

  it("labels the specs block with the token estimate and shows both paths when expanded", () => {
    renderBody(makeTrace());
    fireEvent.click(screen.getByText("Prompt assembly"));
    const label = screen.getByText(/^Project context — attached specs \(untrusted\) · ~\d+ tokens$/);
    expect(label).toHaveTextContent("~" + Math.ceil(SPECS.length / 4) + " tokens");
    fireEvent.click(label);
    const pre = screen.getByText(/### specs\/a\.md/);
    expect(pre).toHaveTextContent("specs/a.md");
    expect(pre).toHaveTextContent("docs/b.md");
  });
});
