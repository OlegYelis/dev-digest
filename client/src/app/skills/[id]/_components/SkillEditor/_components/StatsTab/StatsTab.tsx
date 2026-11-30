"use client";

import React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Card, CircularScore, Donut, ErrorState, Icon, MetricCard, SectionLabel, Skeleton } from "@devdigest/ui";
import { useSkillStats } from "@/lib/hooks/skills";
import { formatRate } from "@/app/skills/helpers";
import { toDonutSegments } from "./helpers";
import { s } from "./styles";

/** Stats tab — last-30d usage tiles, agents using the skill, findings by category. */
export function StatsTab({ skillId }: { skillId: string }) {
  const t = useTranslations("skills");
  const { data: stats, isLoading, isError, refetch } = useSkillStats(skillId);

  if (isError) return <ErrorState title={t("stats.loadError")} onRetry={() => refetch()} />;
  if (isLoading || !stats) return <Skeleton height={120} />;

  const segments = toDonutSegments(stats.by_category);
  return (
    <div>
      <div style={s.tiles}>
        <MetricCard
          label={t("stats.usedBy")}
          value={stats.used_by.length}
          suffix={` ${t("stats.agentsUnit", { count: stats.used_by.length })}`}
        />
        <MetricCard label={t("stats.pullFrequency")} value={formatRate(stats.pull_rate)} />
        <div style={s.acceptTile}>
          <MetricCard label={t("stats.acceptRate")} value={formatRate(stats.accept_rate)} />
          {stats.accept_rate != null && (
            <div style={s.ring}>
              <CircularScore score={Math.round(stats.accept_rate * 100)} size={32} stroke={3} />
            </div>
          )}
        </div>
        <MetricCard label={t("stats.findings30d")} value={stats.findings_30d} />
      </div>
      <div style={s.note}>{t("stats.note")}</div>
      <div style={s.sections}>
        <Card>
          <SectionLabel icon="Cpu">{t("stats.agentsSection")}</SectionLabel>
          {stats.used_by.length === 0 && <div style={s.muted}>{t("stats.noAgents")}</div>}
          {stats.used_by.map((a) => (
            <div key={a.id} style={s.agentRow}>
              <Icon.Cpu size={14} style={s.agentIcon} />
              <span style={s.agentName}>{a.name}</span>
              <Link href={`/agents/${a.id}?tab=skills`} className="mono">
                {t("stats.open")}
              </Link>
            </div>
          ))}
        </Card>
        <Card>
          <SectionLabel icon="Tag">{t("stats.byCategory")}</SectionLabel>
          {segments.length === 0 ? (
            <div style={s.muted}>{t("stats.emptyCategories")}</div>
          ) : (
            <div style={s.donut}>
              <Donut segments={segments} valuePrefix="" decimals={0} />
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
