/* ConventionsView — /conventions for the active repo. Run extraction (or
   Re-scan) starts a background job; its stage is polled and shown as a
   progress bar → curate candidate cards (accept / reject / edit) → "Create
   skill" opens a modal pre-filled with the accepted ones. */
"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button, Card, EmptyState, ErrorState, PercentProgress, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { useActiveRepo } from "@/lib/repo-context";
import {
  useConventions,
  useDeleteConvention,
  useExtractConventions,
  useUpdateConvention,
} from "@/lib/hooks/conventions";
import { ConventionCard } from "../ConventionCard";
import { CreateConventionSkillModal } from "../CreateConventionSkillModal";
import { s } from "./styles";

export function ConventionsView() {
  const t = useTranslations("conventions");
  const format = useFormatter();
  const { repoId, activeRepo, reposLoaded } = useActiveRepo();
  const { data, isLoading, isError, refetch } = useConventions(repoId);
  const extract = useExtractConventions(repoId);
  const update = useUpdateConvention(repoId);
  const remove = useDeleteConvention(repoId);
  const [modalOpen, setModalOpen] = React.useState(false);

  const list = data?.candidates ?? [];
  const accepted = list.filter((c) => c.accepted);
  // The scan is a server-side job: "running" survives navigating away and back.
  const scanning = extract.isPending || data?.status === "running";
  const progress = data?.progress;
  const scanError = data?.status === "failed" ? data.error : extract.isError ? extract.error.message : null;
  const allAccepted = list.length > 0 && accepted.length === list.length;
  // Bulk toggle = one PATCH per card whose state differs (no bulk endpoint needed at this scale).
  const setAllAccepted = (v: boolean) =>
    list.filter((c) => c.accepted !== v).forEach((c) => update.mutate({ id: c.id, patch: { accepted: v } }));
  const busyId = update.isPending ? update.variables?.id : remove.isPending ? remove.variables : undefined;

  return (
    <AppShell crumb={[{ label: t("page.crumbLab") }, { label: t("page.crumbConventions") }]}>
      <div style={s.page}>
        <div style={s.header}>
          <div style={s.headerText}>
            <h1 style={s.h1}>
              {t("page.headingPrefix")}
              <span className="mono" style={s.repo}>{activeRepo?.name ?? t("page.repoFallback")}</span>
            </h1>
            <p style={s.subtitle}>
              {data?.scanned_at
                ? t("page.scanMeta", {
                    count: data.sample_files,
                    ago: format.relativeTime(new Date(data.scanned_at), new Date()),
                  })
                : t("page.subtitle")}
            </p>
          </div>
          {list.length > 0 && (
            <Button kind="secondary" icon="RefreshCw" loading={scanning} onClick={() => extract.mutate()}>
              {scanning ? t("page.scanning") : t("page.rescan")}
            </Button>
          )}
        </div>

        {scanning && (
          <Card style={s.progress}>
            <PercentProgress
              value={progress ? (progress.step / progress.total) * 100 : 0}
              label={
                progress
                  ? t("page.scanStep", { label: t(`page.stage.${progress.stage}`), step: progress.step, total: progress.total })
                  : t("page.scanning")
              }
            />
            <div style={s.progressHint}>{t("page.scanBackground")}</div>
          </Card>
        )}
        {!scanning && scanError && (
          <ErrorState title={t("page.extractionFailed")} body={scanError} onRetry={() => extract.mutate()} />
        )}

        {reposLoaded && !repoId && <EmptyState icon="ListChecks" title={t("page.empty.title")} body={t("page.noRepo")} />}
        {repoId && isLoading && (
          <div style={s.list}>
            <Skeleton height={140} />
            <Skeleton height={140} />
          </div>
        )}
        {isError && <ErrorState body={t("page.loadError")} onRetry={() => refetch()} />}
        {repoId && !isLoading && !isError && !scanning && list.length === 0 && (
          <EmptyState
            icon="ListChecks"
            title={t("page.empty.title")}
            body={t("page.empty.body")}
            cta={t("page.empty.cta")}
            onCta={() => extract.mutate()}
          />
        )}
        {list.length > 0 && (
          <>
            <div style={s.toolbar}>
              <Button
                kind="secondary"
                size="sm"
                icon={allAccepted ? "X" : "Check"}
                disabled={scanning || update.isPending}
                onClick={() => setAllAccepted(!allAccepted)}
              >
                {allAccepted ? t("page.deselectAll") : t("page.selectAll")}
              </Button>
              <span style={s.count}>
                {t("page.acceptedCount", { accepted: accepted.length, total: list.length })}
              </span>
              <Button
                kind="primary"
                size="sm"
                icon="Sparkles"
                disabled={accepted.length === 0 || scanning}
                onClick={() => setModalOpen(true)}
              >
                {t("page.createSkill")}
              </Button>
            </div>
            <div style={s.list}>
              {list.map((c) => (
                <ConventionCard
                  key={c.id}
                  c={c}
                  repo={activeRepo}
                  pending={busyId === c.id || scanning}
                  onToggleAccept={(v) => update.mutate({ id: c.id, patch: { accepted: v } })}
                  onSaveRule={(rule) => update.mutate({ id: c.id, patch: { rule } })}
                  onReject={() => remove.mutate(c.id)}
                />
              ))}
            </div>
          </>
        )}

        {modalOpen && (
          <CreateConventionSkillModal
            accepted={accepted}
            repoName={activeRepo?.name ?? t("page.repoFallback")}
            onClose={() => setModalOpen(false)}
          />
        )}
      </div>
    </AppShell>
  );
}
