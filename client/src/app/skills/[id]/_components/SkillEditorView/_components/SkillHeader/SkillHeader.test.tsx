import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import skills from "../../../../../../../../messages/en/skills.json";
import evalMessages from "../../../../../../../../messages/en/eval.json";
import common from "../../../../../../../../messages/en/common.json";
import { SKILL } from "@/app/skills/testUtils";
import { SkillHeader } from "./SkillHeader";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(skill = SKILL) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify([{ id: "c1" }]), { status: 200, headers: { "content-type": "application/json" } })),
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ skills, eval: evalMessages, common }}>
        <SkillHeader skill={skill} />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

describe("SkillHeader Run on evals", () => {
  it("is disabled with the tooltip when the skill has no linked agent", () => {
    mount({ ...SKILL, agents: [] });
    const btn = screen.getByRole("button", { name: "Run on evals" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("title", "Link this skill to an agent to run its evals");
  });

  it("is enabled once cases load and a host agent exists", async () => {
    mount();
    await waitFor(() => expect(screen.getByRole("button", { name: "Run on evals" })).toBeEnabled());
  });
});
