import React from "react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { screen, cleanup } from "@testing-library/react";
import type { EvalTrendPoint } from "@devdigest/shared";
import { renderWithProviders } from "../../_fixtures";
import { datasetBoundaries, metricSeries } from "./helpers";

// Capture what TrendChart hands the kit LineChart (Recharts renders nothing at 0x0 in jsdom).
const captured: { props?: Record<string, any> } = {};
vi.mock("@devdigest/ui", async (orig) => ({
  ...(await orig<object>()),
  LineChart: (props: Record<string, any>) => {
    captured.props = props;
    return <div data-testid="line-chart" />;
  },
}));
import { TrendChart } from "./TrendChart";

afterEach(cleanup);

const pt = (o: Partial<EvalTrendPoint>): EvalTrendPoint => ({
  run_id: "r", ran_at: "2026-12-01T10:00:00.000Z", model: "gpt-x", agent_version: 7, dataset_version: 3, trials: 5,
  recall: 0.8, precision: null, citation_accuracy: 1, pass_rate: 0.8, cost_usd: null, ...o,
});
const trend = [pt({}), pt({ dataset_version: 3 }), pt({ dataset_version: 4, cost_usd: 0.02 })];

describe("TrendChart", () => {
  it("passes null gaps through and marks the dataset-version boundary", () => {
    renderWithProviders(<TrendChart trend={trend} />);
    // Boundary is where dataset 3 → 4 (index 2); null precision stays a gap, never 0.
    expect(captured.props!.boundaries).toEqual([2]);
    expect(captured.props!.series[1].data).toEqual([null, null, null]);
    expect(datasetBoundaries([pt({}), pt({})])).toEqual([]);
    expect(metricSeries(trend, "recall")).toEqual([0.8, 0.8, 0.8]);
  });

  it("tooltip shows ran at, model, version, dataset, cost, trials; boundary adds the case-set note", () => {
    renderWithProviders(<TrendChart trend={trend} />);
    const { unmount } = renderWithProviders(<>{captured.props!.renderTooltip(2)}</>);
    expect(screen.getByText("Model gpt-x")).toBeInTheDocument();
    expect(screen.getByText("Agent v7")).toBeInTheDocument();
    expect(screen.getByText("Dataset v4")).toBeInTheDocument();
    expect(screen.getByText("Cost $0.020")).toBeInTheDocument();
    expect(screen.getByText("5 cases")).toBeInTheDocument();
    expect(screen.getByText(/Ran at/)).toBeInTheDocument();
    expect(screen.getByText("Case set changed")).toBeInTheDocument();
    unmount();
    renderWithProviders(<>{captured.props!.renderTooltip(0)}</>);
    expect(screen.queryByText("Case set changed")).not.toBeInTheDocument();
  });
});
