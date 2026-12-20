/* CompareRunsModal — two runs old → new: metric cards with signed deltas, dataset warning, system prompt diff, Promote vB. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Card, Icon, Modal, Skeleton } from "@devdigest/ui";
import type { EvalRunDetail } from "@devdigest/shared";
import { METRIC_COLOR, deltaView, formatPct } from "@/components/eval-metric-bar";
import { LineDiff } from "@/components/line-diff";
import { formatCost } from "@/components/run-cost-badge";
import { useAgent } from "@/lib/hooks";
import { useEvalRun, usePromoteRunConfig } from "@/lib/hooks/eval";
import { useAgentSkills, useSkills } from "@/lib/hooks/skills";
import { configEqualsCurrent, costDelta, deltaPts, orderRuns } from "./helpers";

type MetricKey = "recall" | "precision" | "citation_accuracy";
const METRICS: { key: MetricKey; label: "recall" | "precision" | "citation" }[] = [
  { key: "recall", label: "recall" },
  { key: "precision", label: "precision" },
  { key: "citation_accuracy", label: "citation" },
];

const labelStyle = { fontSize: 11, color: "var(--text-muted)", fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase" } as const;
const valueRow = { display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "2px 8px", marginTop: 8 } as const;
const oldValue = { fontSize: 15, color: "var(--text-muted)" } as const;
const newValue = { fontSize: 24, fontWeight: 700 } as const;
const deltaStyle = { fontSize: 12, fontWeight: 500, marginLeft: 4 } as const;
const legend = { display: "flex", gap: 16, fontSize: 12, color: "var(--text-secondary)", marginBottom: 8 } as const;
const legendItem = { display: "inline-flex", alignItems: "center", gap: 6 } as const;
const swatch = { width: 10, height: 10, borderRadius: 2 } as const;

export function CompareRunsModal({ agentId, runIds, onClose }: { agentId: string; runIds: [string, string]; onClose: () => void }) {
  const t = useTranslations("eval");
  const r0 = useEvalRun(runIds[0]);
  const r1 = useEvalRun(runIds[1]);
  const { data: agent } = useAgent(agentId);
  const { data: links } = useAgentSkills(agentId);
  const { data: skills } = useSkills();
  const promote = usePromoteRunConfig(agentId);

  const ready = r0.data && r1.data;
  const [a, b]: [EvalRunDetail, EvalRunDetail] | [undefined, undefined] = ready ? orderRuns(r0.data!, r1.data!) : [undefined, undefined];
  const existing = new Set((skills ?? []).map((s) => s.id));
  const equal = !!(b && agent && links) && configEqualsCurrent(b.config, agent, links, existing);
  const canPromote = !!b && b.owner_kind === "agent" && !!agent && !!links && !!skills && !equal && !promote.isPending;

  return (
    <Modal
      width={1000}
      subtitle={a ? t("compare.subtitleGold", { cases: a.cases_total }) : undefined}
      title={a && b ? t("compare.titleVersions", { a: a.agent_version, b: b.agent_version }) : t("compare.title")}
      onClose={onClose}
      footer={
        <div style={{ display: "flex", gap: 10 }}>
          <Button kind="secondary" onClick={onClose}>{t("compare.close")}</Button>
          {b?.owner_kind === "agent" && (
            <Button kind="primary" icon="GitBranch" disabled={!canPromote} loading={promote.isPending} onClick={() => promote.mutate(b.config, { onSuccess: onClose })}>
              {t("compare.promoteTo", { b: b.agent_version })}
            </Button>
          )}
        </div>
      }
    >
      <div style={{ padding: 24, display: "flex", flexDirection: "column", gap: 16 }}>
        {!a || !b ? (
          <Skeleton height={160} />
        ) : (
          <>
            {a.dataset_version !== b.dataset_version && (
              <p role="alert" style={{ margin: 0, color: "var(--warn, #f5a524)", fontSize: 13 }}>
                {t("compare.datasetWarningVersions", { a: a.dataset_version, b: b.dataset_version })}
              </p>
            )}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
              {METRICS.map(({ key, label }) => {
                const dv = deltaView(deltaPts(a[key], b[key]));
                return (
                  <Card key={key} style={{ padding: 14, minWidth: 0 }}>
                    <div style={labelStyle}>{t(`dashboard.legend.${label}`)}</div>
                    <div style={valueRow}>
                      <span style={oldValue}>{formatPct(a[key])}</span>
                      <span aria-hidden style={oldValue}>→</span>
                      <span style={{ ...newValue, color: METRIC_COLOR[key] }}>{formatPct(b[key])}</span>
                      {dv && <span style={{ ...deltaStyle, color: dv.color }}>{dv.text}</span>}
                    </div>
                  </Card>
                );
              })}
              <Card style={{ padding: 14, minWidth: 0 }}>
                <div style={labelStyle}>{t("compare.cost")}</div>
                <div style={valueRow}>
                  <span style={oldValue}>{formatCost(a.cost_usd)}</span>
                  <span aria-hidden style={oldValue}>→</span>
                  <span style={newValue}>{formatCost(b.cost_usd)}</span>
                  {costDelta(a.cost_usd, b.cost_usd, formatCost) && (
                    <span style={{ ...deltaStyle, color: b.cost_usd! > a.cost_usd! ? "var(--ok)" : "var(--crit)" }}>
                      {costDelta(a.cost_usd, b.cost_usd, formatCost)}
                    </span>
                  )}
                </div>
              </Card>
            </div>
            <div>
              <div style={{ ...labelStyle, display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <Icon.FileText size={13} />
                {t("compare.systemPromptDiff")}
              </div>
              <div style={legend}>
                <span style={legendItem}><span aria-hidden style={{ ...swatch, background: "var(--crit-bg)" }} />{t("compare.legendOld", { v: a.agent_version })}</span>
                <span style={legendItem}><span aria-hidden style={{ ...swatch, background: "var(--ok-bg)" }} />{t("compare.legendNew", { v: b.agent_version })}</span>
              </div>
              {/* Plain-text rendering via LineDiff: prompts are user-authored. */}
              <div style={{ overflowX: "auto" }}><LineDiff oldText={a.config.system_prompt} newText={b.config.system_prompt} identicalLabel={t("compare.identical")} prefix={false} /></div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
