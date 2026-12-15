"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Card, Skeleton } from "@devdigest/ui";
import type { PrBriefRecord } from "@/lib/types";
import { usePrReviews } from "@/lib/hooks";
import { VerdictBanner } from "../../../VerdictBanner";
import { latestReview, missingLabel } from "../../helpers";
import { s } from "../../styles";

interface BriefBannerProps {
  prId: string | null | undefined;
  brief: PrBriefRecord | null | undefined;
  /** GET in flight. */
  isLoading: boolean;
  /** GET failed. */
  isError: boolean;
  /** POST in flight. */
  isPending: boolean;
  /** Last POST failure (shown inline next to the global toast). */
  error?: Error | null;
  onGenerate: () => void;
}

/** Brief summary card: generate / refresh, missing inputs, stale badge; verdict layout when a review exists. */
export function BriefBanner({ prId, brief, isLoading, isError, isPending, error, onGenerate }: BriefBannerProps) {
  const t = useTranslations("brief");
  const { data: reviews } = usePrReviews(prId);
  const review = brief ? latestReview(reviews) : null;

  const extras = brief && (
    <>
      {(brief.stale || brief.missing.length > 0) && (
        <div style={s.meta}>
          {brief.stale && <Badge color="var(--warn)">{t("intent.stale")}</Badge>}
          {brief.missing.length > 0 && (
            <span style={{ ...s.missing, margin: 0 }}>
              {t("missing.line", { list: brief.missing.map((m) => missingLabel(m, t)).join(", ") })}
            </span>
          )}
        </div>
      )}
    </>
  );
  const errorLine = error && <p style={s.error}>{t("error", { message: error.message })}</p>;

  if (brief && review) {
    const blockers = review.findings.filter((f) => f.severity === "CRITICAL" && !f.dismissed_at).length;
    return (
      <div style={s.bannerWrap}>
        <div style={s.refresh(review.score != null && !isPending)}>
          <RefreshButton pending={isPending} onClick={onGenerate} label={t("refresh")} />
        </div>
        {isPending ? (
          <Card>
            <div style={s.pendingBody}>
              <Skeleton height={48} />
            </div>
          </Card>
        ) : (
          <VerdictBanner
            verdict={review.verdict ?? "comment"}
            summary={brief.summary}
            score={review.score}
            findingsCount={review.findings.length}
            blockers={blockers}
          />
        )}
        {extras}
        {errorLine}
      </div>
    );
  }

  return (
    <Card>
      <div style={s.card}>
        {brief ? (
          <>
            <div style={s.refresh(false)}>
              <RefreshButton pending={isPending} onClick={onGenerate} label={t("refresh")} />
            </div>
            {isPending ? (
              <div style={s.pendingBody}>
                <Skeleton height={48} />
              </div>
            ) : (
              <p style={s.summary}>{brief.summary}</p>
            )}
            {extras}
          </>
        ) : isLoading || isPending ? (
          <>
            <Skeleton height={48} />
            {isPending && (
              <div style={s.meta}>
                <Button kind="ghost" size="sm" loading>
                  {t("generating")}
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            {isError && (
              <>
                <p style={{ ...s.muted, margin: 0 }}>{t("unavailable")}</p>
                <p style={s.muted}>{t("unavailableHint")}</p>
              </>
            )}
            <Button kind="ghost" size="sm" icon="Sparkles" onClick={onGenerate}>
              {t("generate")}
            </Button>
          </>
        )}
        {errorLine}
      </div>
    </Card>
  );
}

function RefreshButton({ pending, onClick, label }: { pending: boolean; onClick: () => void; label: string }) {
  return <Button kind="ghost" size="sm" icon="RefreshCw" aria-label={label} loading={pending} onClick={onClick} />;
}
