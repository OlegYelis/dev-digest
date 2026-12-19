/* ContextTab — attach project documents to this agent (picker + injection note). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { ProjectContextPicker } from "@/components/project-context-picker";

export function ContextTab({ agentId }: { agentId: string }) {
  const t = useTranslations("agents");
  return (
    <ProjectContextPicker
      kind="agent"
      ownerId={agentId}
      title={t("context.title")}
      hint={t("context.hint")}
      footer={t("context.footer")}
    />
  );
}
