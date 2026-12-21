/* TrendChart — recall / precision / citation over runs; null = gap, dataset-version change = marked boundary. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { LineChart } from "@devdigest/ui";
import type { EvalTrendPoint } from "@devdigest/shared";
import { formatCost } from "@/components/run-cost-badge";
import { METRIC_COLOR, formatRunDate } from "@/components/eval-metric-bar";
import { datasetBoundaries, metricSeries, trendDomain } from "./helpers";

export function TrendChart({ trend }: { trend: EvalTrendPoint[] }) {
  const t = useTranslations("eval.dashboard");
  const boundaries = React.useMemo(() => datasetBoundaries(trend), [trend]);
  const series = (["recall", "precision", "citation_accuracy"] as const).map((m) => ({
    name: t(`legend.${m === "citation_accuracy" ? "citation" : m}`),
    color: METRIC_COLOR[m],
    data: metricSeries(trend, m),
  }));
  const { yMin, yMax } = trendDomain(series.map((x) => x.data));
  return (
    <LineChart
      series={series}
      h={220}
      yMin={yMin}
      yMax={yMax}
      boundaries={boundaries}
      renderTooltip={(i) => {
        const p = trend[i];
        if (!p) return null;
        return (
          <div>
            <div>{t("tooltip.ranAt", { when: formatRunDate(p.ran_at) })}</div>
            <div>{t("tooltip.model", { model: p.model })}</div>
            <div>{t("tooltip.version", { version: p.agent_version })}</div>
            <div>{t("tooltip.dataset", { version: p.dataset_version })}</div>
            <div>{t("tooltip.cost", { cost: formatCost(p.cost_usd) })}</div>
            <div>{t("tooltip.trials", { count: p.trials })}</div>
            {boundaries.includes(i) && <div>{t("caseSetChanged")}</div>}
          </div>
        );
      }}
    />
  );
}
