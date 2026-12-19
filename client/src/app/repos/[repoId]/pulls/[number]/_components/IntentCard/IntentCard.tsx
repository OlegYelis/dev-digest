"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, Icon, SectionLabel, Skeleton } from "@devdigest/ui";
import { useDetectIntent, usePrIntent } from "@/lib/hooks";
import { missingSources, RISK_ICON } from "./helpers";
import { s } from "./styles";

function Scope({ label, items, positive }: { label: string; items: string[]; positive?: boolean }) {
  const t = useTranslations("brief");
  const Mark = positive ? Icon.Check : Icon.X;
  return (
    <div>
      <div style={{ ...s.colLabel, color: positive ? "var(--ok)" : "var(--text-muted)" }}>
        <Mark size={12} />
        {label}
      </div>
      {items.length === 0 ? (
        <p style={s.empty}>{t("intent.none")}</p>
      ) : (
        <ul style={s.list}>
          {items.map((x) => (
            <li key={x} style={s.item}>
              <span style={positive ? { ...s.dot, background: "var(--ok)" } : s.dot} />
              <span>{x}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Overview INTENT card: detected intent + scope + risk areas, with (re-)detect. */
export function IntentCard({
  prId,
  riskAreas,
}: {
  prId: string | null | undefined;
  /** Replaces the label-only risk chips (the PR Brief's risks); the divider stays here. */
  riskAreas?: React.ReactNode;
}) {
  const t = useTranslations("brief");
  const { data: rec, isLoading } = usePrIntent(prId);
  const detect = useDetectIntent(prId);
  const missing = rec ? missingSources(rec.sources) : [];
  const bodyEmpty = rec?.sources.some((x) => x.kind === "pr_body" && x.status === "skipped");

  const button = (
    <Button kind="ghost" size="sm" icon="RefreshCw" loading={detect.isPending} onClick={() => detect.mutate()}>
      {detect.isPending ? t("intent.detecting") : rec ? t("intent.redetect") : t("intent.detect")}
    </Button>
  );

  return (
    <Card>
      <div style={s.header}>
        <div style={s.headerLabel}>
          <SectionLabel icon="Target">{t("block.intent")}</SectionLabel>
        </div>
        {rec?.confidence === "low" && <Badge color="var(--warn)">{t("intent.lowConfidence")}</Badge>}
        {rec?.stale && <Badge color="var(--warn)">{t("intent.stale")}</Badge>}
      </div>

      {isLoading && <Skeleton height={48} />}
      {!isLoading && !rec && <p style={s.empty}>{t("intent.empty")}</p>}
      {rec && (
        <>
          <p style={s.quote}>“{rec.intent}”</p>
          {(missing.length > 0 || bodyEmpty) && (
            <p style={s.missing}>
              {missing.length > 0
                ? t("intent.missingContext", { list: missing.join(", ") })
                : t("intent.emptyBody")}
            </p>
          )}
          <div style={s.columns}>
            <Scope positive label={t("intent.inScope")} items={rec.in_scope} />
            <Scope label={t("intent.outOfScope")} items={rec.out_of_scope} />
          </div>
          {!riskAreas && rec.risk_areas.length > 0 && (
            <>
              <div style={s.divider} />
              <SectionLabel icon="AlertTriangle">{t("intent.riskAreas")}</SectionLabel>
              <div style={s.chips}>
                {rec.risk_areas.map((r) => {
                  const I = Icon[RISK_ICON[r.kind]];
                  return (
                    <span key={`${r.kind}-${r.label}`} style={s.chip}>
                      <I size={12} />
                      {r.label}
                    </span>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
      {riskAreas && (
        <>
          <div style={s.divider} />
          {riskAreas}
        </>
      )}
      {/* Secondary action: muted, at the very bottom of the card after all content. */}
      {!isLoading && <div style={s.footer}>{button}</div>}
    </Card>
  );
}
