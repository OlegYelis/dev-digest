/* SkillHeader — Sparkles icon, mono name, type badge, vN chip and an overflow
   menu with Delete (confirmed in a Modal, then back to /skills). */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge, Dropdown, Icon, IconBtn } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { useDeleteSkill } from "@/lib/hooks/skills";
import { SKILL_TYPE_COLORS } from "@/lib/skill-type";
import { s } from "./styles";

export function SkillHeader({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const del = useDeleteSkill();
  const [confirming, setConfirming] = React.useState(false);
  const type = SKILL_TYPE_COLORS[skill.type];

  return (
    <div style={s.header}>
      <Icon.Sparkles size={18} style={s.icon} />
      <h1 className="mono" style={s.title}>
        {skill.name}
      </h1>
      <Badge color={type.color} bg={type.bg} mono>
        {t(`listItem.type.${skill.type}`)}
      </Badge>
      <Badge icon="GitCommit" mono>
        {t("editor.version", { version: skill.version })}
      </Badge>
      <div style={s.actions}>
        <Dropdown
          align="right"
          width={180}
          trigger={<IconBtn icon="Menu" label={t("editor.more")} />}
          items={[{ label: t("editor.delete"), icon: "Trash", onClick: () => setConfirming(true) }]}
        />
      </div>
      {confirming && (
        <ConfirmDeleteModal
          title={t("editor.deleteTitle")}
          body={t("editor.deleteBody", { name: skill.name })}
          pending={del.isPending}
          onClose={() => setConfirming(false)}
          onConfirm={() => del.mutate(skill.id, { onSuccess: () => router.push("/skills") })}
        />
      )}
    </div>
  );
}
