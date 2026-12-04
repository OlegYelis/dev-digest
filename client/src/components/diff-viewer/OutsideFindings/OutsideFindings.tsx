/* OutsideFindings — footer list for findings whose start line isn't a rendered
   RIGHT line of this file's patch (or the patch is missing), so none is dropped. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import type { FindingRecord } from "@devdigest/shared";
import { cs } from "../comments";
import type { DiffFindingApi } from "../findings";

export function OutsideFindings({
  findings,
  renderFinding,
}: { findings: FindingRecord[] } & Pick<DiffFindingApi, "renderFinding">) {
  const t = useTranslations("shell");
  if (findings.length === 0) return null;
  return (
    <div style={cs.outdatedWrap}>
      <span style={cs.outdatedTitle}>{t("diffViewer.outsideDiffTitle", { count: findings.length })}</span>
      {findings.map((f) => (
        <React.Fragment key={f.id}>{renderFinding(f)}</React.Fragment>
      ))}
    </div>
  );
}
