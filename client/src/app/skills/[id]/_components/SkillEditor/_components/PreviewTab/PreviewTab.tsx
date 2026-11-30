"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Card, Markdown } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { s } from "./styles";

/** Preview tab — the SAVED body rendered as markdown (kit Markdown: no raw HTML, inert images). */
export function PreviewTab({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  return (
    <div style={s.wrap}>
      <h2 style={s.h2}>{t("previewTab.title")}</h2>
      <div style={s.subtitle}>{t("previewTab.subtitle")}</div>
      <Card>
        {skill.body.trim() ? <Markdown>{skill.body}</Markdown> : <div style={s.empty}>{t("previewTab.empty")}</div>}
      </Card>
    </div>
  );
}
