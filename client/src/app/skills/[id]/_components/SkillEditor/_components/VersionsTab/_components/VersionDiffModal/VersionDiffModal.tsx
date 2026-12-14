"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@devdigest/ui";
import type { Skill, SkillVersion } from "@devdigest/shared";
import { LineDiff } from "@/components/line-diff";

/** Line diff of an old version → the current body. */
export function VersionDiffModal({
  version,
  skill,
  onClose,
}: {
  version: SkillVersion;
  skill: Skill;
  onClose: () => void;
}) {
  const t = useTranslations("skills");
  return (
    <Modal
      width={820}
      title={t("versions.diffTitle", { from: version.version, to: skill.version })}
      subtitle={t("versions.diffSubtitle")}
      onClose={onClose}
    >
      <LineDiff oldText={version.body} newText={skill.body} identicalLabel={t("versions.identical")} />
    </Modal>
  );
}
