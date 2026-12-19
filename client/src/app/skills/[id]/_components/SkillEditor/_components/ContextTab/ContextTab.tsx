/* ContextTab — project-context attachments for a skill (shared picker) + SERIALIZES AS. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel } from "@devdigest/ui";
import { ProjectContextPicker } from "@/components/project-context-picker";
import { useActiveRepo } from "@/lib/repo-context";
import { useContextAttachments, useContextFiles } from "@/lib/hooks/core";
import { serializeByType } from "./helpers";
import { s } from "./styles";

export function ContextTab({ skillId }: { skillId: string }) {
  const t = useTranslations("skills");
  const { repoId } = useActiveRepo();
  // Same query keys as the picker → served from the React Query cache, no extra requests.
  const files = useContextFiles(repoId);
  const attachments = useContextAttachments("skill", skillId);
  const text = serializeByType(attachments.data?.paths ?? [], files.data ?? []);
  return (
    <>
      <ProjectContextPicker kind="skill" ownerId={skillId} title={t("context.title")} hint={t("context.hint")} />
      {/* Display-only grouping (Q-11): the run prompt keeps attach order under one `## Project context` block. */}
      {repoId && text && (
        <section style={s.serialized} aria-label={t("context.serializesAs")}>
          <SectionLabel>{t("context.serializesAs")}</SectionLabel>
          <pre className="mono" style={s.pre}>
            {text}
          </pre>
        </section>
      )}
    </>
  );
}
