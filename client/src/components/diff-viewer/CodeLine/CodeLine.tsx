/* CodeLine — one rendered diff line: gutter number, +/- sign, text, plus the
   hover "+" affordance, any anchored comment threads, and an inline composer. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Icon, SEV } from "@devdigest/ui";
import type { FindingRecord } from "@devdigest/shared";
import { MARKER_KEY } from "../constants";
import { markerFor, type DiffFindingApi } from "../findings";
import { commentTargetFor, type CommentThread, type DiffCommentApi, cs } from "../comments";
import { type Line } from "../helpers";
import { s, lineRowFor, lineSignFor, findingBarFor } from "../styles";
import { CommentThreadView } from "../CommentThreadView";
import { InlineComposer } from "../InlineComposer";

export function CodeLine({
  ln,
  path,
  threads,
  commenting,
  findings,
  findingApi,
  lineRef,
}: {
  ln: Line;
  path: string;
  threads: CommentThread[];
  commenting?: DiffCommentApi;
  findings?: FindingRecord[];
  findingApi?: DiffFindingApi;
  /** The line row only (not its threads/cards) — the deep-link scroll target. */
  lineRef?: React.Ref<HTMLDivElement>;
}) {
  const t = useTranslations("shell");
  const [closed, setClosed] = React.useState<Set<string>>(() => new Set());
  const [hover, setHover] = React.useState(false);
  const [composing, setComposing] = React.useState(false);

  if (ln.kind === "hunk") {
    return (
      <div className="mono" style={s.hunk}>
        {ln.text}
      </div>
    );
  }

  const sign = ln.kind === "add" ? "+" : ln.kind === "del" ? "−" : "";
  const target = commenting?.canComment ? commentTargetFor(ln) : null;
  const marker = findings ? markerFor(findings) : null;
  const showCards = findingApi?.showCards !== false;
  const MarkerIcon = marker ? Icon[SEV[marker].icon] : null;
  const showAdd = hover && !!target && !composing;

  return (
    <div
      style={cs.rowWrap}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div ref={lineRef} style={{ ...lineRowFor(ln.kind), ...(marker ? findingBarFor(SEV[marker].c) : null) }}>
        <span className="mono tnum" style={{ ...s.lineNo, position: "relative" }}>
          {showAdd && target && (
            <button
              type="button"
              title={t("diffViewer.addCommentOnLine")}
              aria-label={t("diffViewer.addCommentOnLine")}
              onClick={() => setComposing(true)}
              style={cs.addBtn}
            >
              +
            </button>
          )}
          {ln.newNo ?? ln.oldNo ?? ""}
        </span>
        <span className="mono" style={lineSignFor(ln.kind)}>
          {sign}
        </span>
        <span className="mono" style={s.lineText}>
          {ln.text || " "}
        </span>
        {marker && MarkerIcon && (showCards ? (
          <button
            type="button"
            onClick={() => setClosed(new Set())}
            style={{ ...cs.markerBtn, color: SEV[marker].c }}
          >
            <MarkerIcon size={12} />
            {t(`diffViewer.${MARKER_KEY[marker]}`)}
          </button>
        ) : (
          // Cards hidden: a click would do nothing visible, so plain text.
          <span style={{ ...cs.markerBtn, color: SEV[marker].c, cursor: "default" }}>
            <MarkerIcon size={12} />
            {t(`diffViewer.${MARKER_KEY[marker]}`)}
          </span>
        ))}
      </div>

      {commenting &&
        commenting.showComments &&
        threads.map((th) => (
          <CommentThreadView key={th.rootId} thread={th} commenting={commenting} path={path} />
        ))}

      {findingApi && showCards && findings && findings.length > 0 && (
        <div style={cs.thread}>
          {findings
            .filter((f) => !closed.has(f.id))
            .map((f) => (
              <React.Fragment key={f.id}>
                {findingApi.renderFinding(f, () => setClosed((c) => new Set(c).add(f.id)))}
              </React.Fragment>
            ))}
        </div>
      )}

      {commenting && composing && target && (
        <InlineComposer
          commenting={commenting}
          path={path}
          line={target.line}
          side={target.side}
          onClose={() => setComposing(false)}
        />
      )}
    </div>
  );
}
