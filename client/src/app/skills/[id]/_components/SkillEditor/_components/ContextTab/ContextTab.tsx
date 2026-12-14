/* ContextTab — project-context attachments for a skill (shared picker). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { ProjectContextPicker } from "@/components/project-context-picker";

export function ContextTab({ skillId }: { skillId: string }) {
  const t = useTranslations("skills");
  return <ProjectContextPicker kind="skill" ownerId={skillId} title={t("context.title")} hint={t("context.hint")} />;
}
