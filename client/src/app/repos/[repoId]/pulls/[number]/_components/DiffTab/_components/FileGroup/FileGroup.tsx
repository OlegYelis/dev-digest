/* FileGroup — one role group of the smart diff: sticky header (chevron, colour
   square, label + subtitle, flagged-files count, file count) and its files. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { Severity, SmartDiffRole } from "@devdigest/shared";
import { COLLAPSED_BY_DEFAULT, ROLE_COLOR, ROLE_LABEL_KEY, ROLE_SUBTITLE_KEY } from "../../constants";
import { s } from "./styles";

export function FileGroup({
  role,
  fileCount,
  flagged,
  forceOpen,
  children,
}: {
  role: SmartDiffRole;
  fileCount: number;
  /** Files with findings + their worst severity (marker colour); count 0 hides the marker. */
  flagged: { count: number; severity: Severity | null };
  /** Opens the group (e.g. it holds the deep-link target). */
  forceOpen?: boolean;
  /** Renders the group's files; `filesOpen` forces every file card open/closed (null = default). */
  children: (filesOpen: boolean | null) => React.ReactNode;
}) {
  const t = useTranslations("prReview");
  const { count: flaggedCount, severity } = flagged;
  const hasFlagged = flaggedCount > 0 && severity !== null;
  // docs/boilerplate start collapsed unless they hold findings.
  const [open, setOpen] = React.useState(hasFlagged || !COLLAPSED_BY_DEFAULT.has(role));
  // Findings can arrive after mount (a review finishing): open the group then.
  React.useEffect(() => {
    if (hasFlagged) setOpen(true);
  }, [hasFlagged]);
  React.useEffect(() => {
    if (forceOpen) setOpen(true);
  }, [forceOpen]);
  const [filesOpen, setFilesOpen] = React.useState<boolean | null>(null);
  // First click collapses every file; the next expands them all (opening the group if needed).
  const toggleFiles = () => {
    const next = !open || filesOpen === false;
    setFilesOpen(next);
    if (next) setOpen(true);
  };
  const filesLabel = t(filesOpen === false || !open ? "smartDiff.expandFiles" : "smartDiff.collapseFiles");
  return (
    <div>
      <div style={s.headWrap}>
        <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} style={s.head}>
          <Icon.ChevronRight
            size={14}
            style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .12s" }}
          />
          <span style={s.square(ROLE_COLOR[role])} />
          <span style={s.label}>{t(`smartDiff.${ROLE_LABEL_KEY[role]}`)}</span>
          <span style={s.subtitle}>{t(`smartDiff.${ROLE_SUBTITLE_KEY[role]}`)}</span>
          <span style={s.right}>
            {hasFlagged && (
              <span style={s.flagged(SEV[severity].c)} aria-label={t("smartDiff.flaggedFiles", { count: flaggedCount })}>
                <span style={s.dot(SEV[severity].c)} />
                {flaggedCount}
              </span>
            )}
            <span style={s.count}>{t("smartDiff.filesCount", { count: fileCount })}</span>
          </span>
        </button>
        <button type="button" onClick={toggleFiles} aria-label={filesLabel} title={filesLabel} style={s.filesBtn}>
          <Icon.ChevronsUpDown size={13} />
        </button>
      </div>
      {open && <div style={s.body}>{children(filesOpen)}</div>}
    </div>
  );
}
