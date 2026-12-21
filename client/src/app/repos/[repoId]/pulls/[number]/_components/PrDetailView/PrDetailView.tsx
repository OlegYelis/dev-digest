/* PrDetailView — /repos/:repoId/pulls/:number. Header + Overview / Agent runs /
   Files changed tabs + run-trace drawer. Tab and open trace live in the query
   (?tab, ?trace) so they survive reload and can be shared. */
"use client";

import React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Skeleton, ErrorState } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { usePrIdByNumber, usePullDetail } from "@/lib/hooks";
import {
  useCancelRun,
  useDeleteRun,
  useInvalidatePrRuns,
  usePrActiveRuns,
  usePrReviews,
  usePrRuns,
} from "@/lib/hooks/reviews";
import { latestAgentFindings } from "@/components/findings-summary";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { ApiError } from "@/lib/api";
import { githubPrUrl } from "@/lib/github-urls";
import { PrDetailHeader } from "../PrDetailHeader";
import { OverviewTab } from "../OverviewTab";
import { FindingsTab } from "../FindingsTab";
import { DiffTab } from "../DiffTab";
import RunTraceDrawer from "../RunTraceDrawer";
import { parseTarget } from "../DiffTab/helpers";
import { targetHref } from "./helpers";
import { useRefetchWhenRunsSettle } from "./useRefetchWhenRunsSettle";
import { s } from "./styles";

export function PrDetailView() {
  const t = useTranslations("prReview");
  const params = useParams<{ repoId: string; number: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { repoId, number } = params;
  const { activeRepo } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const { prId, isLoading: pullsLoading } = usePrIdByNumber(repoId, Number(number));
  const { data: pr, isLoading: detailLoading, isError, error, refetch } = usePullDetail(prId);
  const isLoading = pullsLoading || (prId != null && detailLoading);
  const { data: reviews, refetch: refetchReviews } = usePrReviews(prId);

  // Live run tracking is SERVER-SOURCED (agent_runs status='running'): survives
  // navigation AND reload, and self-clears via polling when runs finish.
  const { data: activeRuns } = usePrActiveRuns(prId);
  const { data: prRuns } = usePrRuns(prId);
  const deleteRun = useDeleteRun(prId);
  const cancel = useCancelRun();
  const invalidateRuns = useInvalidatePrRuns(prId);
  const liveRunIds = (activeRuns ?? []).map((r) => r.run_id);
  const reviewRunning = liveRunIds.length > 0;
  // The diff tab doesn't mount RunStatus, so refresh reviews here when runs settle.
  useRefetchWhenRunsSettle(reviewRunning, refetchReviews);

  const tab = search.get("tab") ?? "overview";
  const traceRunId = search.get("trace");
  const setParam = (key: string, val: string | null) => {
    const sp = new URLSearchParams(search.toString());
    if (val == null) sp.delete(key);
    else sp.set(key, val);
    router.replace(`/repos/${repoId}/pulls/${number}${sp.toString() ? `?${sp.toString()}` : ""}`);
  };
  const setTab = (tb: string) => {
    const sp = new URLSearchParams(search.toString());
    sp.set("tab", tb);
    sp.delete("file");
    sp.delete("line");
    router.replace(`/repos/${repoId}/pulls/${number}?${sp.toString()}`);
  };
  // Brief pointers: push (not replace) so Back returns to Overview.
  const openTarget = (path: string, line: number | null) =>
    router.push(targetHref(repoId, number, search.toString(), path, line));
  const target = parseTarget(search.get("file"), search.get("line"));

  // Reviews come newest-first; each is its own run (grouped into accordions).
  const runs = reviews ?? [];
  const allFindings: FindingRecord[] = runs.flatMap((r) => r.findings);
  // Latest review per agent, dismissed kept (DiffTab shows them muted, doesn't count them).
  const diffFindings = React.useMemo(() => latestAgentFindings(runs), [runs]);
  const lethalTrifecta = allFindings.filter((f) => f.kind === "lethal_trifecta");
  const traceRun = traceRunId ? runs.find((r) => r.run_id === traceRunId) : undefined;

  // The real "owner/repo" (null until the repo is loaded) — used to build
  // github.com deep-links for the header and finding file references.
  const repoFullName = activeRepo?.full_name ?? null;
  const crumb = [
    { label: repoFullName ?? repoId, mono: true, href: `/repos/${repoId}/pulls` },
    { label: t("list.breadcrumb"), href: `/repos/${repoId}/pulls` },
    { label: `#${number}`, mono: true },
  ];

  // Stale/unknown :repoId → friendly empty state instead of a 404 error.
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  if (isLoading) {
    return (
      <AppShell crumb={crumb}>
        <div style={s.loading}>
          <Skeleton height={28} width={420} />
          <Skeleton height={16} width={300} />
          <Skeleton height={200} />
        </div>
      </AppShell>
    );
  }

  if (isError || !pr) {
    return (
      <AppShell crumb={crumb}>
        <ErrorState
          fullScreen
          title={t("detail.loadErrorTitle")}
          body={error instanceof ApiError ? error.message : t("detail.loadErrorBody", { number })}
          onRetry={() => refetch()}
        />
      </AppShell>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <PrDetailHeader
        pr={pr}
        prId={prId}
        tab={tab}
        findingsCount={allFindings.length}
        githubUrl={repoFullName ? githubPrUrl(repoFullName, pr.number) : null}
        onSetTab={setTab}
        onRunStart={() => setTab("findings")}
        onRunsStarted={invalidateRuns.activeRuns}
      />

      <div style={s.body}>
        {tab === "overview" && <OverviewTab
            prId={prId}
            prBody={pr.body}
            repoId={repoId}
            repoFullName={repoFullName}
            headSha={pr.head_sha}
            onOpenTarget={openTarget}
          />}

        {tab === "findings" && (
          <FindingsTab
            prId={prId}
            liveRunIds={liveRunIds}
            reviewRunning={reviewRunning}
            lethalTrifecta={lethalTrifecta}
            runs={runs}
            prRuns={prRuns}
            prCommits={pr.commits}
            repoFullName={repoFullName}
            headSha={pr.head_sha}
            cancelMutation={cancel}
            onOpenTrace={(id) => setParam("trace", id)}
            onDelete={(id) => {
              if (window.confirm(t("detail.confirmDeleteRun"))) deleteRun.mutate(id);
            }}
            onRunDone={() => {
              // A run settled (done OR failed): refresh active runs, the full run
              // history (so a just-failed run shows up immediately) and reviews.
              invalidateRuns.activeRuns();
              invalidateRuns.history();
              refetchReviews();
            }}
          />
        )}

        {tab === "diff" && (
          <DiffTab
            prId={prId}
            filesCount={pr.files_count}
            files={pr.files}
            canComment={pr.status === "open"}
            findings={diffFindings}
            hasReviews={runs.some((r) => r.kind === "review")}
            additions={pr.additions}
            deletions={pr.deletions}
            repoFullName={repoFullName}
            headSha={pr.head_sha}
            target={target ?? undefined}
            reviews={runs}
          />
        )}
      </div>

      {prId && traceRunId && (
        <RunTraceDrawer
          runId={traceRunId}
          prNumber={pr.number}
          findings={traceRun?.findings ?? []}
          agentName={traceRun?.agent_name ?? null}
          onClose={() => setParam("trace", null)}
        />
      )}
    </AppShell>
  );
}
