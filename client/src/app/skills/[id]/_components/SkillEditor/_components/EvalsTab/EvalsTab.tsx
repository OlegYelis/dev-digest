/* EvalsTab — the skill's eval cases (shared panel). Runs need a host agent that links this skill. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { Skill } from "@devdigest/shared";
import { EvalCasesPanel } from "@/components/eval-cases-panel";

export function EvalsTab({ skill }: { skill: Skill }) {
  const t = useTranslations("eval");
  return (
    <EvalCasesPanel
      ownerKind="skill"
      ownerId={skill.id}
      ownerName={skill.name}
      runDisabledReason={skill.agents.length === 0 ? t("evalsTab.noHostTooltip") : undefined}
    />
  );
}
