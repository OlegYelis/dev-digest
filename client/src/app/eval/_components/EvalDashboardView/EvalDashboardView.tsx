/* EvalDashboardView — /eval: every agent's latest eval result + recent runs across the workspace. */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Button, Card, EmptyState, ErrorState, Icon, Sparkline, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { PageContainer } from "@/components/page-shell";
import { EvalMetricBar, METRIC_COLOR, formatPct, formatRunDate } from "@/components/eval-metric-bar";
import { EvalRunStatusChip } from "@/components/eval-run-status";
import { useEvalWorkspaceDashboard, useRunAllEvals } from "@/lib/hooks/eval";
import { hasMetrics, isEmpty, passFraction } from "./helpers";
import { s } from "./styles";

export function EvalDashboardView() {
  const t = useTranslations("eval.dashboard");
  const tp = useTranslations("eval.page");
  const { data, isLoading, isError, refetch } = useEvalWorkspaceDashboard();
  const runAll = useRunAllEvals();
  const empty = isEmpty(data);
  const when = formatRunDate;

  const result = runAll.data;
  const resultLine = result
    ? [t("runAllResult", { started: result.started.length }), result.skipped.length ? t("runAllSkipped", { count: result.skipped.length }) : ""]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <AppShell crumb={[{ label: tp("crumbSkillsLab") }, { label: tp("crumbEvalDashboard") }]}>
      <PageContainer
        title={t("defaultTitle")}
        subtitle={t("subtitleWorkspace")}
        actions={
          <Button kind="primary" icon="Play" loading={runAll.isPending} disabled={empty} onClick={() => runAll.mutate()}>
            {t("runAllAgents")}
          </Button>
        }
      >
        {resultLine && (
          <p role="status" style={s.status}>
            {resultLine}
          </p>
        )}
        {isLoading ? (
          <Skeleton height={160} />
        ) : isError || !data ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <>
            <div style={s.heading}><Icon.Cpu size={13} />{t("agentsHeading")}</div>
            <div style={s.agents}>
              {data.agents.map((a) => {
                const r = a.last_run;
                return (
                  <Link key={a.agent_id} href={`/eval/${a.agent_id}`} style={s.agentRow} aria-label={a.name}>
                    <span style={s.tile}><Icon.Cpu size={16} /></span>
                    <div>
                      <div style={s.name}>
                        {a.name} <span className="mono" style={s.model}>{a.model}</span>
                        {!a.enabled && <span style={s.sub}> · {t("disabled")}</span>}
                      </div>
                      <div style={s.sub}>
                        {r ? t("lastRun", { when: `v${r.agent_version} · ${when(r.started_at)} · ${passFraction(r)} ${t("pass")}` }) : t("neverRun")}
                      </div>
                    </div>
                    <Sparkline data={a.recall_trend} w={80} h={24} color={METRIC_COLOR.recall} />
                    {r && hasMetrics(r) ? (
                      <>
                        <span style={s.metric}>{t("short.recall")}<b className="tnum" style={{ ...s.metricValue, color: METRIC_COLOR.recall }}>{formatPct(r.recall)}</b></span>
                        <span style={s.metric}>{t("short.precision")}<b className="tnum" style={{ ...s.metricValue, color: METRIC_COLOR.precision }}>{formatPct(r.precision)}</b></span>
                        <span style={s.metric}>{t("short.citation")}<b className="tnum" style={{ ...s.metricValue, color: METRIC_COLOR.citation_accuracy }}>{formatPct(r.citation_accuracy)}</b></span>
                      </>
                    ) : (
                      <span style={{ gridColumn: "span 3" }}>{r && <EvalRunStatusChip status={r.status} />}</span>
                    )}
                    <Icon.ChevronRight size={16} />
                  </Link>
                );
              })}
            </div>

            <div style={{ ...s.heading, marginTop: 24 }}><Icon.History size={13} />{t("recentAll")}</div>
            {data.recent_runs.length === 0 ? (
              <EmptyState icon="Gauge" title={t("noRuns")} />
            ) : (
              <Card style={{ padding: 0 }}>
                <table style={s.table}>
                  <tbody>
                    {data.recent_runs.map((r) => (
                      <tr key={r.id}>
                        <td style={{ ...s.td, fontWeight: 600 }}>{r.owner_name}</td>
                        <td style={{ ...s.td, ...s.date }} className="mono">{when(r.started_at)}</td>
                        <td style={{ ...s.td, color: "var(--accent)" }} className="mono">v{r.owner_kind === "skill" ? r.skill_version : r.agent_version}</td>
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
                          {passFraction(r)}
                          {r.status === "partial" && <> <EvalRunStatusChip status="partial" /></>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Card>
            )}
          </>
        )}
      </PageContainer>
    </AppShell>
  );
}
