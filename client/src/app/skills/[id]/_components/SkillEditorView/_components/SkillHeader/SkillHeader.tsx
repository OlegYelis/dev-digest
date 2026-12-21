/* SkillHeader — Sparkles icon, mono name, type badge, vN chip and an overflow
   menu with Delete (confirmed in a Modal, then back to /skills). A skill flagged by
   the injection scan gets a full-width red banner above and a badge next to vN. */
"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Badge, Button, Dropdown, Icon, IconBtn } from "@devdigest/ui";
import type { Skill } from "@devdigest/shared";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { InjectionBadge } from "@/components/injection-badge";
import { useEvalCases, useStartEvalRun } from "@/lib/hooks";
import { useDeleteSkill } from "@/lib/hooks/skills";
import { SKILL_TYPE_COLORS } from "@/lib/skill-type";
import { s } from "./styles";

export function SkillHeader({ skill }: { skill: Skill }) {
  const t = useTranslations("skills");
  const router = useRouter();
  const del = useDeleteSkill();
  const [confirming, setConfirming] = React.useState(false);
  const te = useTranslations("eval");
  const { data: cases = [] } = useEvalCases("skill", skill.id);
  const start = useStartEvalRun("skill", skill.id);
  const noHost = skill.agents.length === 0;
  const type = SKILL_TYPE_COLORS[skill.type];

  return (
    <>
      {skill.injection.length > 0 && (
        <div role="alert" style={s.banner}>
          <Icon.Shield size={16} style={s.bannerIcon} />
          <strong style={s.bannerTitle}>{t("injection.bannerTitle")}</strong>
          <span>{t("injection.bannerBody")}</span>
        </div>
      )}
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
        <InjectionBadge rules={skill.injection} />
        <div style={s.actions}>
          <Button
            kind="secondary"
            icon="Play"
            disabled={noHost || cases.length === 0 || start.isPending}
            title={noHost ? te("evalsTab.noHostTooltip") : undefined}
            onClick={() => start.mutate({})}
          >
            {te("skills.runOnEvals")}
          </Button>
          <Dropdown
            align="right"
            width={180}
            trigger={<IconBtn icon="Menu" label={t("editor.more")} />}
            items={[
              {
                label: t("editor.delete"),
                icon: "Trash",
                onClick: () => setConfirming(true),
              },
            ]}
          />
        </div>
        {confirming && (
          <ConfirmDeleteModal
            title={t("editor.deleteTitle")}
            body={t("editor.deleteBody", { name: skill.name })}
            pending={del.isPending}
            onClose={() => setConfirming(false)}
            onConfirm={() =>
              del.mutate(skill.id, { onSuccess: () => router.push("/skills") })
            }
          />
        )}
      </div>
    </>
  );
}
