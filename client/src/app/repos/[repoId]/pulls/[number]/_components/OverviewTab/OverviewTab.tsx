"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Card, SectionLabel, Skeleton } from "@devdigest/ui";
import { useGenerateBrief, usePrBrief } from "@/lib/hooks";
import { BlastRadiusCard } from "../BlastRadiusCard";
import { HistoryAccordion } from "../HistoryAccordion";
import { IntentCard } from "../IntentCard";
import { BriefBanner, BriefRiskAreas, ReviewFocusCard } from "../PrBrief";
import { s } from "./styles";

interface OverviewTabProps {
  prId: string | null | undefined;
  prBody: string | null | undefined;
  repoId: string;
  repoFullName: string | null;
  headSha: string;
  onOpenTarget: (path: string, line: number | null) => void;
}

export function OverviewTab({ prId, prBody, repoId, repoFullName, headSha, onOpenTarget }: OverviewTabProps) {
  const t = useTranslations("prReview");
  const tb = useTranslations("brief");
  const { data: brief, isLoading, isError } = usePrBrief(prId);
  const generate = useGenerateBrief(prId);
  // GET error => no brief content (AC-23/36); a pending POST shows skeletons in the three positions (AC-45).
  const shown = isError ? null : brief;
  const pending = generate.isPending;
  return (
    <>
      <div>
        <SectionLabel icon="FileText">{tb("block.brief")}</SectionLabel>
        <div style={s.brief}>
          <BriefBanner
            prId={prId}
            brief={shown}
            isLoading={isLoading}
            isError={isError}
            isPending={pending}
            error={generate.error}
            onGenerate={() => generate.mutate()}
          />
        </div>
        <div style={s.topRow}>
          <IntentCard
            prId={prId}
            riskAreas={
              pending ? (
                <Skeleton height={48} />
              ) : shown ? (
                <BriefRiskAreas risks={shown.risks.risks} onOpenTarget={onOpenTarget} />
              ) : undefined
            }
          />
          <BlastRadiusCard prId={prId} repoId={repoId} repoFullName={repoFullName} headSha={headSha}>
            <HistoryAccordion prId={prId} />
          </BlastRadiusCard>
        </div>
      </div>
      {(pending || shown) && (
        <div style={s.focus}>
          {pending || !shown ? (
            <Card>
              <Skeleton height={48} />
            </Card>
          ) : (
            <ReviewFocusCard items={shown.review_focus} onOpenTarget={onOpenTarget} />
          )}
        </div>
      )}
      {prBody && (
        <section>
          <SectionLabel icon="MessageSquare">{t("detail.description")}</SectionLabel>
          <div style={s.descriptionBox}>{prBody}</div>
        </section>
      )}
    </>
  );
}
