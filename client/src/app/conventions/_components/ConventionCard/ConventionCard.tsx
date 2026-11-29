/* ConventionCard — one extracted candidate: italic rule (click to edit; Save/Cancel, Enter/Esc),
   evidence block (path header + copy, verbatim snippet), confidence bar, and
   Accept/Accepted + Reject stacked on the right. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, Icon, IconBtn, MonoLink, ProgressBar } from "@devdigest/ui";
import type { ConventionCandidate } from "@devdigest/shared";
import { githubBlobUrl } from "@/lib/github-urls";
import { COPIED_MS } from "./constants";
import { confidenceColor } from "./helpers";
import { s } from "./styles";

export function ConventionCard({
  c,
  onToggleAccept,
  onReject,
  onSaveRule,
  pending,
  repo,
}: {
  c: ConventionCandidate;
  /** Active repo — the evidence path links to the file on GitHub when known. */
  repo?: { full_name: string; default_branch: string } | null;
  onToggleAccept: (accepted: boolean) => void;
  onReject: () => void;
  onSaveRule: (rule: string) => void;
  pending?: boolean;
}) {
  const t = useTranslations("conventions.card");
  const [draft, setDraft] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const pct = Math.round(c.confidence * 100);

  const commit = () => {
    const rule = draft?.trim();
    if (rule && rule !== c.rule) onSaveRule(rule);
    setDraft(null);
  };
  const copy = () => {
    void navigator.clipboard?.writeText(c.evidence_snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <div style={s.card(c.accepted)}>
      <div style={s.main}>
        {draft !== null ? (
          <>
            <textarea
              autoFocus
              aria-label={t("ruleLabel")}
              value={draft}
              rows={2}
              style={s.ruleInput}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  commit();
                }
                if (e.key === "Escape") setDraft(null);
              }}
            />
            <div style={s.editActions}>
              <Button kind="ghost" size="sm" onClick={() => setDraft(null)}>
                {t("cancel")}
              </Button>
              <Button kind="primary" size="sm" icon="Check" onClick={commit} disabled={!draft.trim()}>
                {t("save")}
              </Button>
            </div>
          </>
        ) : (
          <div
            role="button"
            tabIndex={0}
            title={t("editHint")}
            style={s.rule}
            onClick={() => !pending && setDraft(c.rule)}
            onKeyDown={(e) => e.key === "Enter" && !pending && setDraft(c.rule)}
          >
            {c.rule}
          </div>
        )}

        <div style={s.evidence}>
          <div style={s.evidenceHead}>
            <span className="mono" style={s.path}>
              {repo ? (
                <MonoLink href={githubBlobUrl(repo.full_name, repo.default_branch, c.evidence_path)}>
                  <span style={s.pathLink} title={t("openOnGithub")}>
                    {c.evidence_path}
                    <Icon.ExternalLink size={11} />
                  </span>
                </MonoLink>
              ) : (
                c.evidence_path
              )}
            </span>
            <IconBtn icon={copied ? "Check" : "Copy"} label={copied ? t("copied") : t("copy")} size={24} onClick={copy} />
          </div>
          <pre className="mono" style={s.snippet}>
            {c.evidence_snippet}
          </pre>
        </div>

        <div style={s.confidence}>
          <span style={s.confidenceLabel}>{t("confidence")}</span>
          <div style={s.bar}>
            <ProgressBar value={pct} color={confidenceColor(c.confidence)} height={4} />
          </div>
          <span className="mono tnum" style={s.pct}>
            {pct}%
          </span>
        </div>
      </div>

      <div style={s.actions}>
        <Button
          kind={c.accepted ? "primary" : "secondary"}
          size="sm"
          icon="Check"
          full
          onClick={() => onToggleAccept(!c.accepted)}
          disabled={pending}
          aria-pressed={c.accepted}
        >
          {c.accepted ? t("accepted") : t("accept")}
        </Button>
        <Button kind="secondary" size="sm" icon="X" full onClick={onReject} disabled={pending}>
          {t("reject")}
        </Button>
      </div>
    </div>
  );
}
