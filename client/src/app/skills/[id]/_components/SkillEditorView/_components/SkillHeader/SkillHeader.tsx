/* SkillHeader — Sparkles icon, mono name, type badge, vN chip and an overflow
   menu with Delete (confirmed in a Modal, then back to /skills). */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge, Button, Dropdown, Icon, IconBtn, Modal } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { useDeleteSkill } from "@/lib/hooks/skills";
import { SKILL_TYPE_COLORS } from "@/lib/skill-type";
import { s } from "./styles";

export function SkillHeader({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const del = useDeleteSkill();
  const [confirming, setConfirming] = React.useState(false);
  const type = SKILL_TYPE_COLORS[skill.type];

  const remove = () => del.mutate(skill.id, { onSuccess: () => router.push("/skills") });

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
        <Modal
          width={440}
          title={t("editor.deleteTitle")}
          onClose={() => setConfirming(false)}
          footer={
            <div style={s.footer}>
              <Button kind="ghost" onClick={() => setConfirming(false)}>
                {t("editor.cancel")}
              </Button>
              <Button kind="danger" icon="Trash" onClick={remove} disabled={del.isPending}>
                {del.isPending ? t("editor.deleting") : t("editor.deleteConfirm")}
              </Button>
            </div>
          }
        >
          <div style={s.body}>{t("editor.deleteBody", { name: skill.name })}</div>
        </Modal>
      )}
    </div>
  );
}
