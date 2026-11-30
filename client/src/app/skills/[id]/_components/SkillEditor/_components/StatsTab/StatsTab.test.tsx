import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import type { SkillStats } from "@devdigest/shared";
import { mockFetch, renderSkills } from "@/app/skills/testUtils";
import { StatsTab } from "./StatsTab";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const STATS: SkillStats = {
  used_by: [{ id: "ag1", name: "Security Reviewer" }],
  runs_30d: 4,
  pull_rate: 0.5,
  findings_30d: 3,
  accept_rate: null,
  by_category: [],
};

describe("StatsTab", () => {
  it("renders tiles, null → —, the empty donut text and the agent Open link", async () => {
    mockFetch({ "GET /skills/sk1/stats": () => ({ json: STATS }) });
    renderSkills(<StatsTab skillId="sk1" />);
    expect(await screen.findByText("50%")).toBeInTheDocument();
    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("No findings from runs with this skill in the last 30 days")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/agents/ag1?tab=skills");
  });
});
