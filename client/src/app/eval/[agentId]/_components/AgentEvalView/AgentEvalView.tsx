/* AgentEvalView — /eval/:agentId: metric cards, trend, Recent runs, Compare. */
"use client";

import React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Card, Dropdown, ErrorState, Icon, Skeleton, Sparkline } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { METRIC_COLOR, deltaView, pctNumber } from "@/components/eval-metric-bar";
import { PageContainer } from "@/components/page-shell";
import { useAgent, useAgents } from "@/lib/hooks";
import { useEvalDashboard, useStartEvalRun } from "@/lib/hooks/eval";
import { CompareRunsModal } from "../CompareRunsModal";
import { RecentRunsTable } from "../RecentRunsTable";
import { toggleId } from "../RecentRunsTable/helpers";
import { TrendChart } from "../TrendChart";
import { sparkline, WINDOWS, type Window } from "./helpers";
import { s } from "./styles";

const CARDS = [
  { key: "recall", label: "recall" },
  { key: "precision", label: "precision" },
  { key: "citation_accuracy", label: "citationAccuracy" },
] as const;

export function AgentEvalView() {
  const t = useTranslations("eval");
  const td = useTranslations("eval.dashboard");
  const router = useRouter();
  const { agentId } = useParams<{ agentId: string }>();
  const [days, setDays] = React.useState<Window>(30);
  const [selected, setSelected] = React.useState<string[]>([]);
  const [comparing, setComparing] = React.useState(false);
  const { data: agent } = useAgent(agentId);
  const { data: agents = [] } = useAgents();
  const { data, isLoading, isError, refetch } = useEvalDashboard(agentId, days);
  const start = useStartEvalRun("agent", agentId);

  const changeWindow = (d: Window) => {
    setDays(d);
    setSelected([]);
  };

  return (
    <AppShell crumb={[{ label: t("page.crumbSkillsLab") }, { label: t("page.crumbEvalDashboard"), href: "/eval" }, { label: agent?.name ?? "" }]}>
      <PageContainer
        back={<Link href="/eval" style={s.back}><Icon.ChevronLeft size={14} />{td("allAgents")}</Link>}
        title={
          <>
            {data?.owner_name ?? agent?.name ?? td("defaultTitle")} {(data?.model ?? agent?.model) && <span className="mono" style={s.model}>{data?.model ?? agent?.model}</span>}
          </>
        }
        subtitle={data ? td("regressionHarness", { runs: data.runs_total, cases: data.cases_total }) : undefined}
        actions={
          <div style={s.controls}>
            <Dropdown
              align="right"
              trigger={<Button kind="secondary" icon="Cpu" iconRight="ChevronDown" aria-label={td("agentSelector")}>{agent?.name ?? td("agentSelector")}</Button>}
              items={agents.map((a) => ({ label: a.name, onClick: () => router.push(`/eval/${a.id}`) }))}
            />
            <Dropdown
              align="right"
              width={140}
              trigger={<Button kind="secondary" icon="Calendar" iconRight="ChevronDown" aria-label={td("windowSelector")}>{td(`window.${days}`)}</Button>}
              items={WINDOWS.map((w) => ({ label: td(`window.${w}`), onClick: () => changeWindow(w) }))}
            />
            <Button
              kind="primary"
              icon="Play"
              loading={start.isPending}
              disabled={!data || data.cases_total === 0}
              onClick={() => start.mutate({})}
            >
              {td("runEvalPlain")}
            </Button>
          </div>
        }
      >
        {isLoading ? (
          <Skeleton height={240} />
        ) : isError || !data ? (
          <ErrorState onRetry={() => refetch()} />
        ) : (
          <>
            {data.alert && (
              <p role="alert" style={s.banner}>
                {td("alert", {
                  metric: td(`legend.${data.alert.metric === "citation_accuracy" ? "citation" : data.alert.metric}`),
                  pts: data.alert.drop_pts,
                  version: data.alert.agent_version,
                })}
              </p>
            )}
            <div style={s.cards}>
              {CARDS.map(({ key, label }) => {
                const dv = deltaView(data.delta[key]);
                const spark = sparkline(data.trend, key);
                return (
                  <div key={key} style={s.card}>
                    <div style={s.cardLabel}>
                      <span>{td(`metrics.${label}`)}</span>
                      {spark.length > 1 && <Sparkline data={spark} w={56} h={20} color={METRIC_COLOR[key]} />}
                    </div>
                    <div style={s.value} className="tnum">
                      {pctNumber(data.current[key])}
                      {data.current[key] != null && <span style={s.pctSign}>%</span>}
                      {dv && <span style={{ ...s.delta, color: dv.color }}>{dv.text}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
            <Card style={s.panel}>
              <div style={s.panelHead}>
                <div style={s.heading}><Icon.TrendingUp size={13} />{td("metricTrend")}</div>
                <div style={s.legend}>
                  {(["recall", "precision", "citation_accuracy"] as const).map((m) => (
                    <span key={m} style={s.legendItem}>
                      <span aria-hidden style={{ ...s.legendLine, background: METRIC_COLOR[m] }} />
                      {td(`legend.${m === "citation_accuracy" ? "citation" : m}`)}
                    </span>
                  ))}
                </div>
              </div>
              {data.trend.length === 0 ? <div>{td("trendEmpty")}</div> : <TrendChart trend={data.trend} />}
            </Card>
            <RecentRunsTable
              runs={data.recent_runs}
              selected={selected}
              onToggle={(id) => setSelected((x) => toggleId(x, id))}
              onCompare={() => setComparing(true)}
            />
          </>
        )}
        {comparing && selected.length === 2 && (
          <CompareRunsModal agentId={agentId} runIds={[selected[0]!, selected[1]!]} onClose={() => setComparing(false)} />
        )}
      </PageContainer>
    </AppShell>
  );
}
