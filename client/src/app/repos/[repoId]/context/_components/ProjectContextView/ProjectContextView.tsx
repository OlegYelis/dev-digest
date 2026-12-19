/* ProjectContextView — /repos/:repoId/context. Left: discovered docs; right: the selected
   doc (preview / local edit / diff). Fetches GET /repos/:id/context. */
"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Skeleton, EmptyState, ErrorState } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { RepoNotFound } from "@/components/repo-not-found";
import { useContextFiles, useReindexContext } from "@/lib/hooks/core";
import { useActiveRepo, useRepoNotFound } from "@/lib/repo-context";
import { effectiveSelection } from "./helpers";
import { s } from "./styles";
import { DocList } from "./_components/DocList";
import { DocPane } from "./_components/DocPane";

export function ProjectContextView() {
  const t = useTranslations("context");
  const { repoId } = useParams<{ repoId: string }>();
  const { activeRepo } = useActiveRepo();
  const repoNotFound = useRepoNotFound(repoId);
  const files = useContextFiles(repoNotFound ? null : repoId);
  const reindex = useReindexContext();
  const [selected, setSelected] = React.useState<string | null>(null);

  const crumb = [{ label: activeRepo?.full_name ?? repoId, mono: true }, { label: t("title") }];
  if (repoNotFound) {
    return (
      <AppShell crumb={crumb}>
        <RepoNotFound />
      </AppShell>
    );
  }

  const docs = files.data ?? [];
  const path = effectiveSelection(docs, selected);

  return (
    <AppShell crumb={crumb}>
      {files.isLoading ? (
        <div style={s.center}>
          <Skeleton height={160} />
        </div>
      ) : files.isError ? (
        <div style={s.center}>
          <ErrorState body={t("loadError")} onRetry={() => files.refetch()} />
        </div>
      ) : docs.length === 0 ? (
        <div style={s.center}>
          <EmptyState icon="FileText" title={t("empty.title")} body={t("empty.body")} />
        </div>
      ) : (
        <div style={s.layout}>
          <DocList
            docs={docs}
            selected={path}
            onSelect={setSelected}
            updatedAt={files.dataUpdatedAt}
            rescanning={reindex.isPending}
            onRescan={() => reindex.mutate(repoId)}
          />
          {path && <DocPane key={path} repoId={repoId} path={path} />}
        </div>
      )}
    </AppShell>
  );
}
