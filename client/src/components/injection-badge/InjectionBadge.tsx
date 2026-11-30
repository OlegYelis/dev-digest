/* InjectionBadge — red "Injection detected" chip for skills the server's
   prompt-injection scan flagged (Skill.injection non-empty). Used on the skill
   card, the skill header and the agent's Skills tab. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon } from "@devdigest/ui";
import { s } from "./styles";

export function InjectionBadge({ rules }: { rules: string[] }) {
  const t = useTranslations("common");
  if (rules.length === 0) return null;
  return (
    // Shrinks with an ellipsis in tight flex rows (sidebar card) instead of pushing siblings out.
    <span title={rules.join(", ")} style={s.wrap}>
      <Badge color="var(--crit)" bg="var(--crit-bg)" style={s.badge}>
        <Icon.Shield size={12} style={s.icon} />
        <span style={s.text}>{t("injection.badge")}</span>
      </Badge>
    </span>
  );
}
