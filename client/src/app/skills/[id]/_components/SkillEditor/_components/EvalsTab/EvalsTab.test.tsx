import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import evalMessages from "../../../../../../../../messages/en/eval.json";
import common from "../../../../../../../../messages/en/common.json";
import { SKILL } from "@/app/skills/testUtils";
import { EvalsTab } from "./EvalsTab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const CASE = {
  id: "c1", owner_kind: "skill", owner_id: "sk1", input_diff: "", input_files: null, input_meta: null, notes: null,
  name: "case-one", expected_output: [], revision: 1, status: "never_run", expected_count: 0, got_count: null, last_result: null,
};

function mount(skill = SKILL) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify([CASE]), { status: 200, headers: { "content-type": "application/json" } })),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ eval: evalMessages, common }}>
        <EvalsTab skill={skill} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("EvalsTab", () => {
  it("lists the skill's cases and enables Run all evals when a host agent exists", async () => {
    mount();
    expect(await screen.findByText("case-one")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Run all evals" })).toBeEnabled();
  });

  it("disables runs with the no-host tooltip when the skill has no linked agent", async () => {
    mount({ ...SKILL, agents: [] });
    await screen.findByText("case-one");
    const btn = screen.getByRole("button", { name: "Run all evals" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", "Link this skill to an agent to run its evals");
  });
});
