import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

// Recharts' ResponsiveContainer measures 0x0 in jsdom; give it a fixed size so the real chart draws.
vi.mock("recharts", async (orig) => {
  const m = await orig<typeof import("recharts")>();
  return { ...m, ResponsiveContainer: ({ children }: { children: React.ReactElement }) => React.cloneElement(children, { width: 600, height: 200 } as object) };
});
import { LineChart } from "@devdigest/ui";

afterEach(cleanup);

describe("LineChart boundaries in the DOM", () => {
  it("renders one chart-boundary element per boundary index", () => {
    const { container } = render(<LineChart series={[{ name: "Recall", color: "red", data: [0.5, 0.6, 0.7] }]} boundaries={[2]} yMin={0} yMax={1} />);
    expect(container.querySelectorAll('[data-testid="chart-boundary"]').length).toBe(1);
  });
});

import { evenTicks } from "@/vendor/ui/charts/LineChart";
describe("evenTicks", () => {
  it("labels every gridline including the domain floor", () => {
    // Expected: floor 0.2 and top 1 both get a tick; an off-step floor is still included.
    expect(evenTicks(0.2, 1)).toEqual([0.2, 0.4, 0.6, 0.8, 1]);
    expect(evenTicks(0.6, 1)).toEqual([0.6, 0.7, 0.8, 0.9, 1]);
    expect(evenTicks(0.1, 1)).toEqual([0.1, 0.2, 0.4, 0.6, 0.8, 1]);
  });
});

describe("LineChart y-axis labels in the DOM", () => {
  it("renders a label for every tick, including the floor and the top", () => {
    // Expected: each gridline tick has its rendered text (Recharts must not thin them out).
    const { container } = render(<LineChart series={[{ name: "Recall", color: "red", data: [0.2, 0.6, 1] }]} yMin={0.2} yMax={1} />);
    const labels = [...container.querySelectorAll(".recharts-yAxis .recharts-cartesian-axis-tick-value")].map((n) => n.textContent);
    expect(labels).toEqual(["0.2", "0.4", "0.6", "0.8", "1.0"]);
  });
});
