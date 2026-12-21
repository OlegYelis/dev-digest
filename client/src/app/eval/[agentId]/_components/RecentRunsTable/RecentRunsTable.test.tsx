import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup, fireEvent } from "@testing-library/react";
import { renderWithProviders, run } from "../../_fixtures";
import { RecentRunsTable } from "./RecentRunsTable";
import { canCompare, toggleId } from "./helpers";

afterEach(cleanup);

const runs = [
  run({ id: "r1", agent_version: 5 }),
  run({ id: "r2", agent_version: 6 }),
  run({ id: "r3", agent_version: 7 }),
  run({ id: "r4", status: "failed", recall: null, precision: null, citation_accuracy: null }),
  run({ id: "r5", status: "queued", recall: null, precision: null, citation_accuracy: null, cost_usd: null }),
  run({ id: "r6", status: "partial", recall: 0.4 }),
];

describe("RecentRunsTable", () => {
  it("enables Compare only with exactly 2 selected (0/1/2/3)", () => {
    const onToggle = vi.fn();
    const states = [[], ["r1"], ["r1", "r2"], ["r1", "r2", "r3"]];
    const enabled = states.map((sel) => {
      const { unmount } = renderWithProviders(<RecentRunsTable runs={runs} selected={sel} onToggle={onToggle} onCompare={() => {}} />);
      const on = !(screen.getByRole("button", { name: "Compare" }) as HTMLButtonElement).disabled;
      if (sel.length === 2) expect(screen.getByText("2 selected")).toBeInTheDocument();
      unmount();
      return on;
    });
    // Only the 2-selection enables Compare (AC-37).
    expect(enabled).toEqual([false, false, true, false]);
  });

  it("toggles a run through its checkbox", () => {
    const onToggle = vi.fn();
    renderWithProviders(<RecentRunsTable runs={runs} selected={[]} onToggle={onToggle} onCompare={() => {}} />);
    fireEvent.click(screen.getAllByRole("checkbox")[1]!);
    expect(onToggle).toHaveBeenCalledWith("r2");
  });

  it("shows status in place of metrics, partial with its metrics, and cost '—' when null (AC-47)", () => {
    renderWithProviders(<RecentRunsTable runs={runs} selected={[]} onToggle={() => {}} onCompare={() => {}} />);
    expect(screen.getByText("Failed")).toBeInTheDocument();
    expect(screen.getByText("Queued")).toBeInTheDocument();
    expect(screen.getAllByText("Partial").length).toBe(1);
    expect(screen.getByText("40%")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$0.012").length).toBeGreaterThan(0);
  });

  it("helpers", () => {
    expect(toggleId(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleId(["a", "b"], "a")).toEqual(["b"]);
    expect(canCompare(["a", "b"])).toBe(true);
  });
});
