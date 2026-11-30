/* SkillCard — grid/sidebar card: type icon + mono name, enabled toggle, delete
   (same as AgentCard), 2-line description, type + version + source badges, and agents /
   pull / accept footer. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge, Icon, Toggle } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { InjectionBadge } from "@/components/injection-badge";
import { useDeleteSkill } from "@/lib/hooks/skills";
import { SKILL_TYPE_COLORS } from "@/lib/skill-type";
import { formatRate } from "@/app/skills/helpers";
import { SOURCE_ICON } from "./constants";
import { s } from "./styles";

export function SkillCard({
  skill,
  active,
  onClick,
  onToggle,
}: {
  skill: Skill;
  active?: boolean;
  onClick?: () => void;
  onToggle?: (enabled: boolean) => void;
}) {
  const t = useTranslations("skills");
  const router = useRouter();
  const del = useDeleteSkill();
  const [confirming, setConfirming] = React.useState(false);
  const type = SKILL_TYPE_COLORS[skill.type];
  const SourceIcon = Icon[SOURCE_ICON[skill.source]];
  const flagged = skill.injection.length > 0;
  return (
    <div onClick={onClick} style={s.card(!!active, skill.enabled, flagged)}>
      <div style={s.headerRow}>
        <div style={s.iconBox(type.color, type.bg)}>
          <Icon.Sparkles size={14} />
        </div>
        <span className="mono" style={s.name}>
          {skill.name}
        </span>
        <InjectionBadge rules={skill.injection} />
        <span style={s.spacer} />
        {onToggle && (
          <div onClick={(e) => e.stopPropagation()} aria-label={t("card.toggle")} style={s.noShrink}>
            <Toggle on={skill.enabled} onChange={onToggle} size={14} />
          </div>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            setConfirming(true);
          }}
          disabled={del.isPending}
          title={t("card.delete")}
          aria-label={t("card.delete")}
          style={s.deleteBtn(del.isPending)}
        >
          <Icon.Trash size={14} style={del.isPending ? s.spin : undefined} />
        </button>
      </div>
      {confirming && (
        <ConfirmDeleteModal
          title={t("editor.deleteTitle")}
          body={t("editor.deleteBody", { name: skill.name })}
          pending={del.isPending}
          onClose={() => setConfirming(false)}
          // Deleting the skill that is open in the editor → back to the list.
          onConfirm={() => del.mutate(skill.id, { onSuccess: () => active && router.push("/skills") })}
        />
      )}
      <div style={s.description}>{skill.description || t("card.noDescription")}</div>
      <div style={s.badges}>
        <Badge color={type.color} bg={type.bg} mono>
          {t(`listItem.type.${skill.type}`)}
        </Badge>
        <Badge icon="GitCommit" mono>
          {t("editor.version", { version: skill.version })}
        </Badge>
        <span style={s.source}>
          <SourceIcon size={12} />
          {t(`listItem.source.${skill.source}`)}
        </span>
        {flagged && <span style={s.blocked}>{t("injection.blocked")}</span>}
      </div>
      <div style={s.footer}>
        <span>{t("card.agents", { count: skill.agents.length })}</span>
        <span>{t("card.pull", { rate: formatRate(skill.pull_rate) })}</span>
        <span style={s.accept}>{t("card.accept", { rate: formatRate(skill.accept_rate) })}</span>
      </div>
    </div>
  );
}
