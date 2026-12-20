/* FindingCard — ported from findings.jsx (createElement → TSX).
   Severity icon+label, category, file:line, confidence, markdown rationale +
   suggestion, accept/dismiss actions. Accept/dismiss reflect persisted
   timestamps. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import {
  Icon,
  SeverityBadge,
  CategoryTag,
  MonoLink,
  IconBtn,
  ConfidenceNum,
  Button,
  Markdown,
  type Severity,
  type Category,
} from "@devdigest/ui";
import type { FindingRecord, FindingActionKind } from "@devdigest/shared";
import { SEV_COLOR, SEV_COLOR_FALLBACK } from "./constants";
import { lineLabel } from "./helpers";
import { githubBlobUrl } from "@/lib/github-urls";
import { s } from "./styles";

export function FindingCard({
  f,
  focused,
  defaultExpanded,
  onAction,
  onClose,
  pending,
  repoFullName,
  headSha,
  evalSource,
  onTurnIntoEval,
}: {
  f: FindingRecord;
  focused?: boolean;
  defaultExpanded?: boolean;
  onAction?: (action: FindingActionKind, reply?: string) => void;
  /** Inline-in-diff variant: adds an X (hide this card) next to the chevron. */
  onClose?: () => void;
  pending?: boolean;
  repoFullName?: string | null;
  headSha?: string | null;
  /** Offer "Turn into eval case" on an accepted/dismissed card; `unavailable` = review agent gone. */
  evalSource?: "available" | "unavailable";
  onTurnIntoEval?: () => void;
}) {
  const t = useTranslations("prReview");
  const te = useTranslations("eval");
  const [expanded, setExpanded] = React.useState(defaultExpanded ?? false);
  const sevColor = SEV_COLOR[f.severity] ?? SEV_COLOR_FALLBACK;
  const fileHref =
    repoFullName && headSha
      ? githubBlobUrl(repoFullName, headSha, f.file, f.start_line, f.end_line)
      : undefined;
  const accepted = !!f.accepted_at;
  const dismissed = !!f.dismissed_at;
  const muted = accepted || dismissed;

  return (
    <div data-finding-id={f.id} style={s.card(!!focused, sevColor, muted)}>
      <div onClick={() => setExpanded((e) => !e)} style={s.header}>
        <div style={s.badgeWrap}>
          <SeverityBadge severity={f.severity as Severity} compact />
        </div>
        <div style={s.headerMain}>
          <div style={s.titleRow}>
            <span style={s.title(muted, dismissed)}>{f.title}</span>
            <CategoryTag category={f.category as Category} />
            {accepted && <span style={s.acceptedTag}>{t("finding.accepted")}</span>}
            {dismissed && <span style={s.dismissedTag}>{t("finding.dismissed")}</span>}
          </div>
          <div style={s.metaRow}>
            {onClose ? (
              <span className="mono" style={s.lineRef}>
                {t("finding.lineRef", { line: lineLabel(f) })}
              </span>
            ) : (
              <MonoLink href={fileHref}>
                {f.file}:{lineLabel(f)}
              </MonoLink>
            )}
            <ConfidenceNum value={f.confidence} />
          </div>
        </div>
        <Icon.ChevronDown size={16} style={s.chevron(expanded)} />
        {onClose && (
          <span onClick={(e) => e.stopPropagation()} style={s.closeWrap}>
            <IconBtn icon="X" size={24} label={t("finding.close")} onClick={onClose} />
          </span>
        )}
      </div>

      {expanded && (
        <div style={s.body}>
          <div style={s.prose}>
            <Markdown>{f.rationale}</Markdown>
          </div>
          {f.suggestion && (
            <div style={s.suggestionWrap}>
              <div style={s.suggestionLabel}>{t("finding.suggestedFix")}</div>
              <div style={s.prose}>
                <Markdown>{f.suggestion}</Markdown>
              </div>
            </div>
          )}

          <div style={s.actions}>
            <Button
              kind="secondary"
              size="sm"
              icon="Check"
              disabled={pending}
              active={accepted}
              onClick={() => onAction?.("accept")}
            >
              {t("finding.accept")}
            </Button>
            <Button
              kind="ghost"
              size="sm"
              icon="X"
              disabled={pending}
              active={dismissed}
              onClick={() => onAction?.("dismiss")}
            >
              {t("finding.dismiss")}
            </Button>
            {muted && evalSource && (
              <Button
                kind="secondary"
                size="sm"
                icon="FlaskConical"
                disabled={evalSource === "unavailable"}
                title={evalSource === "unavailable" ? te("finding.sourceUnavailable") : undefined}
                onClick={() => onTurnIntoEval?.()}
              >
                {te("finding.turnInto")}
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
