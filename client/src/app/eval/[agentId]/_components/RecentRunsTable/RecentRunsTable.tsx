/* RecentRunsTable — agent runs with a select checkbox; "N selected" + Compare (enabled at exactly 2). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Card, Checkbox, Icon } from "@devdigest/ui";
import type { EvalRunSummary } from "@devdigest/shared";
import { EvalMetricBar, METRIC_COLOR, formatRunDate } from "@/components/eval-metric-bar";
import { EvalRunStatusChip } from "@/components/eval-run-status";
import { formatCost } from "@/components/run-cost-badge";
import { canCompare } from "./helpers";
import { s } from "./styles";

const hasMetrics = (r: Pick<EvalRunSummary, "status">) => r.status === "completed" || r.status === "partial";

export function RecentRunsTable({
  runs,
  selected,
  onToggle,
  onCompare,
}: {
  runs: EvalRunSummary[];
  selected: string[];
  onToggle: (id: string) => void;
  onCompare: () => void;
}) {
  const t = useTranslations("eval.dashboard");
  return (
    <section>
      <div style={s.head}>
        <div style={s.title}><Icon.History size={13} />{t("recentRuns")}</div>
        {selected.length > 0 && <span style={s.count}>{t("selected", { count: selected.length })}</span>}
        <Button kind="primary" icon="ChevronsUpDown" style={{ marginLeft: "auto" }} disabled={!canCompare(selected)} onClick={onCompare}>
          {t("compare")}
        </Button>
      </div>
      {runs.length === 0 ? (
        <div style={s.empty}>{t("noRuns")}</div>
      ) : (
        <Card style={{ padding: 0 }}>
          <table style={s.table}>
            <thead>
              <tr>
                <th style={s.th} />
                {(["ranAt", "version", "recall", "precision", "citation", "pass", "cost"] as const).map((k) => (
                  <th key={k} style={s.th}>{t(`table.${k}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {runs.map((r) => (
                <tr key={r.id}>
                  <td style={s.td}>
                    <Checkbox
                      checked={selected.includes(r.id)}
                      onChange={() => onToggle(r.id)}
                      label={<span style={s.hidden}>{t("selectRun", { version: `v${r.agent_version}` })}</span>}
                    />
                  </td>
                  <td style={{ ...s.td, ...s.date }} className="mono">{formatRunDate(r.started_at)}</td>
                  <td style={{ ...s.td, color: "var(--accent)" }} className="mono">v{r.agent_version}</td>
                  {hasMetrics(r) ? (
                    <>
                      <td style={s.td}><EvalMetricBar value={r.recall} color={METRIC_COLOR.recall} /></td>
                      <td style={s.td}><EvalMetricBar value={r.precision} color={METRIC_COLOR.precision} /></td>
                      <td style={s.td}><EvalMetricBar value={r.citation_accuracy} color={METRIC_COLOR.citation_accuracy} /></td>
                    </>
                  ) : (
                    <td style={s.td} colSpan={3}><EvalRunStatusChip status={r.status} /></td>
                  )}
                  <td style={{ ...s.td, fontWeight: 700 }} className="mono">
                    {r.cases_passed}/{r.cases_total}
                    {r.status === "partial" && <> <EvalRunStatusChip status="partial" /></>}
                  </td>
                  <td style={s.td} className="mono">{formatCost(r.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </section>
  );
}
