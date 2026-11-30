/* SkillEditorView — /skills/:id. Left: SkillsSidebar; right: the skill header +
   SkillEditor. Tab state lives in ?tab= (unknown → config). */
"use client";

import React from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ErrorState, Skeleton } from "@devdigest/ui";
import { AppShell } from "@/components/app-shell";
import { useSkill } from "@/lib/hooks/skills";
import { ApiError } from "@/lib/api";
import { SkillsSidebar } from "@/app/skills/_components/SkillsSidebar";
import { SkillEditor } from "../SkillEditor";
import { TABS } from "../SkillEditor/constants";
import { SkillHeader } from "./_components/SkillHeader";
import { s } from "./styles";

export function SkillEditorView() {
  const t = useTranslations("skills");
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const { data: skill, isLoading, isError, error, refetch } = useSkill(id);

  const requested = search.get("tab") ?? "";
  const tab = TABS.some((tb) => tb.key === requested) ? requested : "config";
  const setTab = (tb: string) => {
    const sp = new URLSearchParams(search.toString());
    sp.set("tab", tb);
    router.replace(`/skills/${id}?${sp.toString()}`);
  };

  const crumb = [
    { label: t("page.crumbLab") },
    { label: t("page.crumbSkills"), href: "/skills" },
    { label: skill?.name ?? t("detail.crumbSkill") },
  ];

  if (isError || (!isLoading && !skill)) {
    const notFound = error instanceof ApiError && error.status === 404;
    return (
      <AppShell crumb={crumb}>
        <ErrorState
          fullScreen
          title={notFound ? t("detail.notFound.title") : t("detail.loadError")}
          body={notFound ? t("detail.notFound.body") : error instanceof ApiError ? error.message : undefined}
          onRetry={notFound ? undefined : () => refetch()}
        />
      </AppShell>
    );
  }

  return (
    <AppShell crumb={crumb}>
      <div style={s.layout}>
        <SkillsSidebar activeId={id} tab={tab} />
        {isLoading || !skill ? (
          <div style={s.loading}>
            <Skeleton height={24} width={240} />
            <Skeleton height={200} />
          </div>
        ) : (
          <div style={s.main}>
            <SkillHeader skill={skill} />
            <div style={s.editorScroll}>
              <SkillEditor skill={skill} tab={tab} onTab={setTab} />
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
