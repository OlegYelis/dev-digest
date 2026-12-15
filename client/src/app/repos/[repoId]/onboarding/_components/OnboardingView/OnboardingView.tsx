/* OnboardingView — /repos/:repoId/onboarding. Left: TOC; right: header + section cards.
   GET /repos/:id/onboarding (404 → null) and POST …/generate. */
"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button, Skeleton, EmptyState, ErrorState } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { ApiError } from "@/lib/api";
import { useGenerateOnboarding, useOnboarding } from "@/lib/hooks/onboarding";
import { useRepoIntelStatus } from "@/lib/hooks/repo-intel";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { SectionCard } from "../SectionCard";
import { TourHeader } from "../TourHeader";
import { TourToc } from "../TourToc";
import { s } from "./styles";

export function OnboardingView() {
  const t = useTranslations("onboarding");
  const { repoId } = useParams<{ repoId: string }>();
  const { activeRepo } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const id = repoNotFound ? null : repoId;
  const tour = useOnboarding(id);
  const intel = useRepoIntelStatus(id);
  const generate = useGenerateOnboarding(id);

  const fullName = activeRepo?.full_name ?? repoId;
  const repoName = activeRepo?.name ?? fullName.split("/").pop() ?? fullName;
  const crumb = [{ label: fullName, mono: true }, { label: t("title") }];
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  const data = tour.data;
  // AC-7/EC-11: clone_path unset, or the server says the directory is gone (409 no_checkout)
  const noCheckout =
    (!!activeRepo && !activeRepo.clone_path) ||
    (generate.error instanceof ApiError && generate.error.code === "no_checkout");

  return (
    <AppShell crumb={crumb}>
      {tour.isLoading ? (
        <div style={s.center}>
          <Skeleton height={160} />
        </div>
      ) : tour.isError ? (
        <div style={s.center}>
          <ErrorState
            title={t("loadError.title")}
            body={tour.error instanceof Error ? tour.error.message : t("unknownError")}
            onRetry={() => tour.refetch()} />
        </div>
      ) : !data ? (
        <div style={s.center}>
          {noCheckout ? (
            <>
              <EmptyState icon="GitBranch" title={t("noCheckout.title")} body={t("noCheckout.body")} />
              {/* AC-7: Generate stays visible but disabled without a checkout */}
              <div style={s.disabledCta}>
                <Button icon="Plus" disabled>
                  {t("generate.cta")}
                </Button>
              </div>
            </>
          ) : (
            <EmptyState
              icon="Workflow"
              title={t("generate.title")}
              body={t("generate.body")}
              cta={generate.isPending ? t("generate.generating") : t("generate.cta")}
              ctaLoading={generate.isPending}
              onCta={() => generate.mutate()}
            />
          )}
        </div>
      ) : (
        <div style={s.layout}>
          <TourToc kinds={data.sections.map((x) => x.kind)} />
          <div style={s.main}>
            <TourHeader
              tour={data}
              repoName={repoName}
              currentSha={intel.data?.lastIndexedSha}
              regenerating={generate.isPending}
              onRegenerate={() => generate.mutate()}
              regenerateDisabled={noCheckout}
            />
            {noCheckout && (
              <p role="note" style={s.notice}>
                {t("noCheckout.body")}
              </p>
            )}
            {data.sections.map((section) => (
              <SectionCard
                key={section.kind}
                section={section}
                repoFullName={fullName}
                indexSha={data.index_sha}
                hotnessAvailable={data.hotness_available}
              />
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
