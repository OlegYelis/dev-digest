"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import type { Onboarding } from "@/lib/types";
import { isOutOfDate, shortSha, statusLine } from "../OnboardingView/helpers";
import { COPIED_MS } from "./constants";
import { s } from "./styles";

export interface TourHeaderProps {
  tour: Onboarding;
  repoName: string;
  /** Current index SHA from the repo-intel state; undefined while unknown. */
  currentSha: string | undefined;
  regenerating: boolean;
  onRegenerate: () => void;
  /** AC-7: no checkout → Regenerate can't work. */
  regenerateDisabled?: boolean;
}

export function TourHeader({ tour, repoName, currentSha, regenerating, onRegenerate, regenerateDisabled }: TourHeaderProps) {
  const t = useTranslations("onboarding");
  const format = useFormatter();
  const [copied, setCopied] = React.useState(false);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin + window.location.pathname);
    } catch {
      return; // clipboard denied: no "copied" claim
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  const outOfDate = isOutOfDate(tour.index_sha, currentSha);

  return (
    <header>
      <div style={s.row}>
        <div>
          <h1 style={s.h1}>
            {t.rich("heading", { name: repoName, repo: (c) => <span style={s.repo}>{c}</span> })}
          </h1>
          <p style={s.muted}>
            {t("meta", {
              files: format.number(tour.files_indexed),
              time: format.relativeTime(new Date(tour.generated_at), { now: new Date(), style: "narrow" }),
            })}
          </p>
          {statusLine(tour).map((l) => (
            <p key={l.key} style={s.muted}>
              {t(l.key, l.values)}
            </p>
          ))}
        </div>
        <div style={s.actions}>
          {outOfDate && tour.index_sha && currentSha && (
            <span style={{ ...s.muted, margin: 0 }}>
              {t("outOfDate", { generated: shortSha(tour.index_sha), current: shortSha(currentSha) })}
            </span>
          )}
          <Button icon="RefreshCw" loading={regenerating} disabled={regenerating || regenerateDisabled} onClick={onRegenerate}>
            {regenerating ? t("regenerating") : t("regenerate")}
          </Button>
          <Button icon="Link" onClick={share}>
            {copied ? t("copied") : t("shareLink")}
          </Button>
        </div>
      </div>
    </header>
  );
}
