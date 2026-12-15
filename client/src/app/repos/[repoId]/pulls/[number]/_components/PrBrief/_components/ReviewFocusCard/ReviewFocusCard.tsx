"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Card, SectionLabel } from "@devdigest/ui";
import type { ReviewFocusItem } from "@/lib/types";
import { s } from "../../styles";

/** Review focus: ordered file:line pointers with a reason. All text is rendered as plain React text. */
export function ReviewFocusCard({
  items,
  onOpenTarget,
}: {
  items: ReviewFocusItem[];
  onOpenTarget: (path: string, line: number | null) => void;
}) {
  const t = useTranslations("brief");
  return (
    <Card>
      <div style={s.focusHeader}>
        <SectionLabel icon="ListChecks">{t("reviewFocus.title")}</SectionLabel>
        <Badge color="var(--accent-text)" bg="var(--accent-bg)" style={s.focusBadge}>
          {items.length}
        </Badge>
      </div>
      {items.length === 0 ? (
        <p style={s.empty}>{t("reviewFocus.empty")}</p>
      ) : (
        <ul style={s.focusList}>
          {items.map((it, i) => {
            const target = `${it.file}:${it.line}`;
            return (
              <li key={`${target}-${i}`} style={s.focusRow}>
                <span aria-hidden="true" style={s.bullet}>
                  ▸
                </span>
                <span>
                  <button
                    type="button"
                    className="mono"
                    style={s.focusLink}
                    aria-label={t("reviewFocus.open", { target })}
                    onClick={() => onOpenTarget(it.file, it.line)}
                  >
                    {target}
                  </button>
                  {` — ${it.reason}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
