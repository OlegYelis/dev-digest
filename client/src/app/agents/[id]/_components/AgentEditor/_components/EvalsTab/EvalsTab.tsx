/* EvalsTab — agent editor Evals tab: EVAL METRICS header + link to the dashboard, four metric
   cards (30-day window) and the shared eval cases panel. */
"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { EvalCasesPanel } from "@/components/eval-cases-panel";
import { Icon } from "@devdigest/ui";
import { METRIC_COLOR, deltaView, formatPct } from "@/components/eval-metric-bar";
import { useEvalDashboard } from "@/lib/hooks";
import { s } from "./styles";

const CARDS = [
  { key: "recall", label: "recall" },
  { key: "precision", label: "precision" },
  { key: "citation_accuracy", label: "citationAccuracy" },
] as const;

export function EvalsTab({ agentId, agentName }: { agentId: string; agentName: string }) {
  const t = useTranslations("eval");
  const { data } = useEvalDashboard(agentId, 30);
  return (
    <div>
      <div style={s.head}>
        <div style={s.title}><Icon.Gauge size={13} />{t("evalsTab.metricsHeading")}</div>
        <Link href={`/eval/${agentId}`} style={s.link}>
          {t("evalsTab.viewFullDashboard")}
        </Link>
      </div>
      <div style={s.cards}>
        {CARDS.map(({ key, label }) => {
          const dv = deltaView(data?.delta[key]);
          return (
            <div key={key} style={s.card}>
              <div style={s.label}>{t(`dashboard.metrics.${label}`)}</div>
              <div style={{ ...s.value, color: METRIC_COLOR[key] }} className="tnum">
                {formatPct(data?.current[key])}
                {dv && <span style={{ ...s.delta, color: dv.color }}>{dv.text}</span>}
              </div>
            </div>
          );
        })}
        <div style={s.card}>
          <div style={s.label}>{t("evalsTab.tracesLabel")}</div>
          <div style={s.value} className="tnum">
            {data ? `${data.current.traces_passed}/${data.current.traces_total}` : "—"}
          </div>
        </div>
      </div>
      <EvalCasesPanel ownerKind="agent" ownerId={agentId} ownerName={agentName} />
    </div>
  );
}
