/* FileCard — one collapsible file in the diff: header (path, +/- stat, comment
   count) and, when open, its parsed lines plus any outdated comments. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import type { PrFile } from "@/lib/types";
import { worstSeverity } from "@/lib/severity";
import { AUTO_EXPAND_MAX_LINES } from "../constants";
import { parsePatch, type Line } from "../helpers";
import {
  buildThreads,
  keysForLine,
  partitionThreads,
  type CommentThread,
  type DiffCommentApi,
} from "../comments";
import { lineKey } from "../comments";
import { partitionFindings, type DiffFindingApi } from "../findings";
import { s, chevronFor } from "../styles";
import { CodeLine } from "../CodeLine";
import { OutdatedComments } from "../OutdatedComments";
import { OutsideFindings } from "../OutsideFindings";

/** Threads anchored to a given parsed line (RIGHT=new, LEFT=old). */
function threadsForLine(ln: Line, matched: Map<string, CommentThread[]>): CommentThread[] {
  if (matched.size === 0) return [];
  const out: CommentThread[] = [];
  for (const key of keysForLine(ln)) {
    const list = matched.get(key);
    if (list) out.push(...list);
  }
  return out;
}

/** Deep-link target inside the diff (line null → file header). */
export interface DiffTarget {
  path: string;
  line: number | null;
}

const NO_FINDINGS: FindingRecord[] = [];

export function FileCard({
  file,
  commenting,
  findingApi,
  defaultOpen,
  target,
}: {
  file: PrFile;
  commenting?: DiffCommentApi;
  findingApi?: DiffFindingApi;
  defaultOpen?: boolean;
  target?: DiffTarget;
}) {
  const t = useTranslations("shell");
  const [open, setOpen] = React.useState(
    defaultOpen ?? (file.additions ?? 0) + (file.deletions ?? 0) <= AUTO_EXPAND_MAX_LINES
  );
  const lines = React.useMemo(() => parsePatch(file.patch), [file.patch]);

  const isTarget = !!target;
  const targetLine = target?.line ?? null;
  // First rendered row on the target's new-side line; none → scroll to the header. The ref sits on the
  // line row itself: centring the whole CodeLine (row + tall finding cards) pushed the line under the sticky chrome.
  const targetIdx = targetLine == null ? -1 : lines.findIndex((ln) => ln.kind !== "hunk" && ln.newNo === targetLine);
  const headerRef = React.useRef<HTMLDivElement>(null);
  const rowRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!isTarget) return;
    setOpen(true);
    // "center", not "start" + scroll-margin: --pr-header-h isn't published yet on first load, and the
    // Smart-order sticky group header would still cover a row aligned right under the PR header.
    const id = requestAnimationFrame(() => (rowRef.current ?? headerRef.current)?.scrollIntoView({ block: "center" }));
    return () => cancelAnimationFrame(id);
  }, [isTarget, targetIdx]);

  // Lines a comment/finding can anchor to (RIGHT=new line, LEFT=old line).
  const renderedKeys = React.useMemo(() => {
    const keys = new Set<string>();
    for (const ln of lines) for (const k of keysForLine(ln)) keys.add(k);
    return keys;
  }, [lines]);

  // Group this file's comments into threads, then split into ones we can anchor
  // to a rendered line vs. "outdated" (GitHub dropped the line / it's not here).
  const comments = commenting?.comments;
  const { matched, outdated } = React.useMemo(() => {
    if (!comments) return { matched: new Map<string, CommentThread[]>(), outdated: [] };
    return partitionThreads(buildThreads(comments.filter((c) => c.path === file.path)), renderedKeys);
  }, [comments, file.path, renderedKeys]);

  const allFindings = findingApi?.findings;
  const fileFindings = React.useMemo(
    () => allFindings?.filter((f) => f.file === file.path) ?? NO_FINDINGS,
    [allFindings, file.path],
  );
  const { matched: matchedFindings, outside } = React.useMemo(
    () => partitionFindings(fileFindings, renderedKeys),
    [fileFindings, renderedKeys],
  );
  const worst = React.useMemo(() => worstSeverity(fileFindings), [fileFindings]);

  const commentCount = commenting
    ? commenting.comments.filter((c) => c.path === file.path).length
    : 0;

  return (
    <div style={isTarget ? s.fileCardTarget : s.fileCard} data-target={isTarget ? "true" : undefined}>
      <div ref={headerRef} onClick={() => setOpen((o) => !o)} style={s.fileHeader}>
        <Icon.ChevronRight size={13} style={chevronFor(open)} />
        <Icon.FileText size={14} style={s.fileIcon} />
        <span className="mono" style={s.filePath}>
          {file.path}
        </span>
        {worst && (
          <span
            role="img"
            aria-label={t("diffViewer.hasFindings")}
            title={t("diffViewer.hasFindings")}
            style={{ ...s.findingsDot, background: SEV[worst].c }}
          />
        )}
        <span className="mono tnum" style={s.fileStat}>
          <span style={s.addText}>+{file.additions}</span>{" "}
          <span style={s.delText}>−{file.deletions}</span>
        </span>
        {commentCount > 0 && (
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, color: "var(--text-muted)" }}
          >
            <Icon.MessageSquare size={12} />
            {commentCount}
          </span>
        )}
      </div>
      {open && (
        <div style={s.fileBody}>
          {lines.length === 0 ? (
            <div style={s.noDiff}>{t("diffViewer.noDiffText")}</div>
          ) : (
            lines.map((ln, i) => (
              <CodeLine
                key={i}
                ln={ln}
                lineRef={i === targetIdx ? rowRef : undefined}
                path={file.path}
                threads={threadsForLine(ln, matched)}
                commenting={commenting}
                findings={
                  findingApi && (ln.kind === "add" || ln.kind === "ctx")
                    ? matchedFindings.get(lineKey("RIGHT", ln.newNo) ?? "")
                    : undefined
                }
                findingApi={findingApi}
              />
            ))
          )}
          {commenting && commenting.showComments && <OutdatedComments threads={outdated} />}
          {findingApi && findingApi.showCards && (
            <OutsideFindings findings={outside} renderFinding={findingApi.renderFinding} />
          )}
        </div>
      )}
    </div>
  );
}
