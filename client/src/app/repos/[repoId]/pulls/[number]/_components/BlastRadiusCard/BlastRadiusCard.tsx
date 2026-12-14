"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Button, Card, Icon, SectionLabel, Skeleton } from "@devdigest/ui";
import { useBlastRadius, useResyncRepoIntel } from "@/lib/hooks";
import { BlastGraphModal } from "./_components/BlastGraph";
import { BlastTree } from "./_components/BlastTree";
import { s } from "./styles";

interface BlastRadiusCardProps {
  prId: string | null | undefined;
  repoId: string;
  repoFullName: string | null;
  headSha: string;
  /** Rendered after a divider at the bottom of the card (e.g. the history accordion). */
  children?: React.ReactNode;
}


/** Overview "Blast radius" card: stats row, Tree/Graph toggle, degraded note + Resync. */
export function BlastRadiusCard({ prId, repoId, repoFullName, headSha, children }: BlastRadiusCardProps) {
  const tb = useTranslations("brief");
  const t = useTranslations("blast");
  const { data, isLoading, isError } = useBlastRadius(prId);
  const resync = useResyncRepoIntel(repoId);
  const [graphOpen, setGraphOpen] = useState(false);

  const stat = (icon: "Code" | "CornerDownRight" | "Globe" | "Clock", n: number, label: string) => {
    const I = Icon[icon];
    return (
      <span style={s.stat}>
        <I size={13} style={{ color: "var(--text-muted)" }} />
        <b className="tnum" style={s.statNum}>{n}</b>
        {label}
      </span>
    );
  };

  return (
    <Card>
      <div style={s.header}>
        <div style={s.headerLabel}>
          <SectionLabel icon="Workflow">{tb("block.blast")}</SectionLabel>
        </div>
      </div>

      {isLoading && <Skeleton height={48} />}
      {isError && <p style={s.muted}>{t("error")}</p>}
      {data && (
        <>
          <div style={s.statsRow}>
            <div style={s.stats}>
              {stat("Code", data.stats.symbols, t("stat.symbols"))}
              {stat("CornerDownRight", data.stats.callers, t("stat.callers"))}
              {stat("Globe", data.stats.endpoints, t("stat.endpoints"))}
              {stat("Clock", data.stats.crons, t("stat.crons"))}
            </div>
            <div style={s.toggle}>
              <button type="button" aria-pressed style={{ ...s.toggleBtn, background: "var(--bg-elevated)", color: "var(--text-primary)" }}>
                {t("view.tree")}
              </button>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => setGraphOpen(true)}
                style={{ ...s.toggleBtn, background: "transparent", color: "var(--text-muted)" }}
              >
                {t("view.graph")}
              </button>
            </div>
          </div>
          {data.degraded && (
            <div style={s.degraded}>
              <p style={s.degradedText}>{t(`degraded.${data.reason ?? "no_data"}`)}</p>
              <Button
                kind="ghost"
                size="sm"
                icon="RefreshCw"
                disabled={resync.isPending}
                onClick={() => resync.mutate()}
              >
                {resync.isPending ? t("resync.pending") : t("resync.button")}
              </Button>
            </div>
          )}
          {data.downstream.length === 0 ? (
            <p style={s.muted}>{t("noDownstream", { count: data.stats.symbols })}</p>
          ) : (
            <BlastTree downstream={data.downstream} repoFullName={repoFullName} headSha={data.index_sha ?? headSha} />
          )}
          {graphOpen && <BlastGraphModal downstream={data.downstream} onClose={() => setGraphOpen(false)} />}
        </>
      )}
      {children && <div style={s.divider}>{children}</div>}
    </Card>
  );
}
