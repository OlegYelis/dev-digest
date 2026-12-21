import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import type { EvalConfigSnapshotView } from "@devdigest/shared";
import { mockFetch } from "@/app/skills/testUtils";
import { renderWithProviders, runDetail } from "../../_fixtures";
import { CompareRunsModal } from "./CompareRunsModal";
import { configEqualsCurrent } from "./helpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const cfg = (o: Partial<EvalConfigSnapshotView> = {}): EvalConfigSnapshotView => ({
  provider: "openai", model: "gpt", system_prompt: "rule one\nrule two", strategy: "single-pass", ci_fail_on: "critical", repo_intel: true,
  skills: [
    { id: "s1", name: "one", version: 1, order: 0, enabled: true, injected: true },
    { id: "gone", name: "deleted", version: 1, order: 1, enabled: true, injected: true },
    { id: "s2", name: "two", version: 1, order: 2, enabled: false, injected: false },
  ],
  ...o,
});

const agent = { id: "a1", name: "Security", description: "", provider: "openai", model: "gpt", system_prompt: "rule one", enabled: true, version: 7, strategy: "single-pass", ci_fail_on: "critical", repo_intel: true };
const runA = runDetail({ id: "rA", agent_version: 6, started_at: "2026-11-01T10:00:00.000Z", recall: 0.78, dataset_version: 3, config: cfg({ system_prompt: "rule one" }) });
const runB = runDetail({ id: "rB", agent_version: 7, started_at: "2026-12-01T10:00:00.000Z", recall: 0.82, dataset_version: 4, config: cfg() });
const skill = (id: string) => ({ id, name: id, description: "", type: "rubric", source: "manual", body: "", enabled: true, version: 1, agents: [], pull_rate: 0, accept_rate: null, injection: [] });
const skillsRoutes = { "GET /skills": () => ({ json: [skill("s1"), skill("s2")] }) };

function routes(links: { skill_id: string; order: number; enabled: boolean }[], extra: Parameters<typeof mockFetch>[0] = {}) {
  return mockFetch({
    "GET /eval-runs/rA": () => ({ json: runA }),
    "GET /eval-runs/rB": () => ({ json: runB }),
    "GET /agents/a1": () => ({ json: agent }),
    "GET /agents/a1/skills": () => ({ json: links.map((l) => ({ agent_id: "a1", ...l })) }),
    ...skillsRoutes,
    ...extra,
  });
}

describe("CompareRunsModal", () => {
  it("orders old → new, shows v6 → v7, 78% → 82% ▲4pt, the added prompt line and the dataset warning", async () => {
    routes([]);
    // Passed in reverse order on purpose: the modal orders by start time.
    renderWithProviders(<CompareRunsModal agentId="a1" runIds={["rB", "rA"]} onClose={() => {}} />);
    expect(await screen.findByText("Compare runs · v6 → v7")).toBeInTheDocument();
    // Old value muted, arrow, new value; the delta is its own element.
    expect(screen.getByText("78%")).toBeInTheDocument();
    expect(screen.getByText("82%")).toBeInTheDocument();
    expect(screen.getByText("Old prompt vs new — metric deltas and prompt diff on the 5-trace gold set")).toBeInTheDocument();
    expect(screen.getByText("v6 (old)")).toBeInTheDocument();
    expect(screen.getByText("▲4pt")).toBeInTheDocument();
    expect(screen.getByText("System prompt diff")).toBeInTheDocument();
    expect(screen.getByText(/rule two/).closest("[data-kind]")).toHaveAttribute("data-kind", "add");
    // Datasets 3 and 4 named in the warning.
    expect(screen.getByRole("alert")).toHaveTextContent("dataset v3 and v4");
  });

  it("Promote sends PUT with run B fields, then the skill links in run B's order, skipping a deleted skill", async () => {
    const fetch = routes([{ skill_id: "s1", order: 0, enabled: false }], {
      "PUT /agents/a1": () => ({ json: agent }),
      "POST /agents/a1/skills": () => ({ json: [] }),
    });
    const onClose = vi.fn();
    renderWithProviders(<CompareRunsModal agentId="a1" runIds={["rA", "rB"]} onClose={onClose} />);
    const btn = await screen.findByRole("button", { name: "Promote v7" });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const sent = (m: string, p: string) => {
      const c = fetch.mock.calls.find(([u, i]) => new URL(String(u), "http://x").pathname === p && (i as RequestInit | undefined)?.method === m)!;
      return JSON.parse(String((c[1] as RequestInit).body));
    };
    expect(sent("PUT", "/agents/a1")).toMatchObject({ system_prompt: "rule one\nrule two", model: "gpt", ci_fail_on: "critical" });
    // "gone" no longer exists, so it is skipped; remaining order and enabled flags kept.
    expect(sent("POST", "/agents/a1/skills")).toEqual({ items: [{ skill_id: "s1", enabled: true }, { skill_id: "s2", enabled: false }] });
  });

  it("Promote is disabled when fields and links already equal run B's", async () => {

    // Same agent prompt as run B.
    mockFetch({
      "GET /eval-runs/rA": () => ({ json: runA }),
      "GET /eval-runs/rB": () => ({ json: runB }),
      "GET /agents/a1": () => ({ json: { ...agent, system_prompt: "rule one\nrule two" } }),
      "GET /agents/a1/skills": () => ({ json: [{ agent_id: "a1", skill_id: "s1", order: 0, enabled: true }, { agent_id: "a1", skill_id: "s2", order: 1, enabled: false }] }),
      ...skillsRoutes,
    });
    renderWithProviders(<CompareRunsModal agentId="a1" runIds={["rA", "rB"]} onClose={() => {}} />);
    const btn = await screen.findByRole("button", { name: "Promote v7" });
    await new Promise((r) => setTimeout(r, 150));
    expect(btn).toBeDisabled();
  });
});

describe("configEqualsCurrent", () => {
  const a = { ...agent } as never;
  const existing = new Set(["s1", "s2"]);
  const c = cfg({ system_prompt: "rule one" });
  it("is enabled-for-promote (false) when only the links differ", () => {
    expect(configEqualsCurrent(c, a, [{ skill_id: "s1", order: 0, enabled: true }], existing)).toBe(false);
  });
  it("is true when fields match and links match after dropping deleted skills", () => {
    const links = [{ skill_id: "s1", order: 0, enabled: true }, { skill_id: "s2", order: 1, enabled: false }];
    expect(configEqualsCurrent(c, a, links, existing)).toBe(true);
  });
});
