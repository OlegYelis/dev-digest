"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@devdigest/ui";
import type { Skill, SkillVersion } from "@devdigest/shared";
import { lineDiff } from "../../helpers";
import { s } from "./styles";

const PREFIX = { add: "+ ", del: "- ", same: "  " } as const;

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
  const lines = React.useMemo(() => lineDiff(version.body, skill.body), [version.body, skill.body]);
  const changed = lines.some((l) => l.kind !== "same");
  return (
    <Modal
      width={820}
      title={t("versions.diffTitle", { from: version.version, to: skill.version })}
      subtitle={t("versions.diffSubtitle")}
      onClose={onClose}
    >
      <div className="mono" style={s.body}>
        {!changed && <div style={s.empty}>{t("versions.identical")}</div>}
        {lines.map((l, i) => (
          <div key={i} data-kind={l.kind} style={s.line(l.kind)}>
            {PREFIX[l.kind]}
            {l.text}
          </div>
        ))}
      </div>
    </Modal>
  );
}
