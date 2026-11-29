import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { AgentSkillLink, Skill } from "@devdigest/shared";
import messages from "../../../../../../../../messages/en/agents.json";
import common from "../../../../../../../../messages/en/common.json";
import { SkillsTab } from "./SkillsTab";

const sk = (id: string, name: string, extra: Partial<Skill> = {}): Skill =>
  ({ id, name, description: "", type: "rubric", source: "manual", body: "", enabled: true, version: 1, agents: [], injection: [], ...extra }) as Skill;

const SKILLS: Skill[] = [
  sk("s1", "pr-quality-rubric"),
  sk("s2", "secret-leakage-gate", { type: "security", enabled: false }),
  sk("s3", "no-then-chains", { type: "convention" }),
  sk("s4", "skil-13", { type: "custom", source: "imported_url", injection: ["instruction_override"] }),
];
const LINKS: AgentSkillLink[] = [
  { agent_id: "ag1", skill_id: "s1", order: 0, enabled: true },
  { agent_id: "ag1", skill_id: "s2", order: 1, enabled: true },
];

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
    if (url.endsWith("/agents/ag1/skills") && init?.method === "POST") {
      const { items } = JSON.parse(String(init.body)) as { items: { skill_id: string; enabled: boolean }[] };
      return json(items.map((it, order) => ({ agent_id: "ag1", order, ...it })));
    }
    if (url.endsWith("/agents/ag1/skills")) return json(LINKS);
    if (url.endsWith("/skills")) return json(SKILLS);
    return new Response("not found", { status: 404 });
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderTab() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale="en" messages={{ agents: messages, common }}>
        <SkillsTab agentId="ag1" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

/** Posted list as "id" (checked) / "-id" (unchecked), in order. */
function posted() {
  const call = fetchMock.mock.calls.find(([, init]) => (init as RequestInit | undefined)?.method === "POST");
  expect(call?.[0]).toMatch(/\/agents\/ag1\/skills$/);
  const { items } = JSON.parse(String((call![1] as RequestInit).body)) as {
    items: { skill_id: string; enabled: boolean }[];
  };
  return items.map((it) => (it.enabled ? it.skill_id : `-${it.skill_id}`));
}

describe("Agent editor › SkillsTab", () => {
  it("shows {linked} of {total} and the globally-disabled badge", async () => {
    renderTab();
    expect(await screen.findByText("2 of 4 enabled")).toBeInTheDocument();
    const disabledRow = screen.getByTestId("skill-row-secret-leakage-gate");
    expect(within(disabledRow).getByText("disabled")).toBeInTheDocument();
    expect(within(screen.getByTestId("skill-row-pr-quality-rubric")).queryByText("disabled")).toBeNull();
  });

  it("marks a skill flagged by the injection scan", async () => {
    renderTab();
    const row = await screen.findByTestId("skill-row-skil-13");
    expect(within(row).getByText("Injection detected")).toBeInTheDocument();
    expect(within(row).getByRole("checkbox")).toBeDisabled();
    expect(within(screen.getByTestId("skill-row-no-then-chains")).queryByText("Injection detected")).toBeNull();
  });

  it("checking a skill keeps it where it is", async () => {
    renderTab();
    const row = await screen.findByTestId("skill-row-no-then-chains");
    fireEvent.click(within(row).getByRole("checkbox"));
    await waitFor(() => expect(posted()).toEqual(["s1", "s2", "s3", "-s4"]));
  });

  it("unchecking a skill keeps its position (it does not move down)", async () => {
    renderTab();
    const row = await screen.findByTestId("skill-row-pr-quality-rubric");
    fireEvent.click(within(row).getByRole("checkbox"));
    await waitFor(() => expect(posted()).toEqual(["-s1", "s2", "-s3", "-s4"]));
  });

  it("dragging any skill (checked or not) reorders the whole list", async () => {
    renderTab();
    fireEvent.dragStart(await screen.findByTestId("skill-row-no-then-chains"));
    fireEvent.drop(screen.getByTestId("skill-row-pr-quality-rubric"));
    await waitFor(() => expect(posted()).toEqual(["-s3", "s1", "s2", "-s4"]));
  });
});
