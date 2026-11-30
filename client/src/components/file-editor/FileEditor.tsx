"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon } from "@devdigest/ui";
import { estimateTokens } from "@/lib/skill-type";
import { s } from "./styles";

/** File-style text editor (skill body, agent system prompt): header (file name,
    unsaved, tokens) and a
    monospace textarea with a line-number gutter that scrolls with it.
    Lines don't wrap (white-space: pre) so gutter rows stay aligned. */
// shortcut: no markdown syntax highlighting; swap in a code editor if users ask
export function FileEditor({
  fileName,
  value,
  onChange,
  dirty,
}: {
  fileName: string;
  value: string;
  onChange: (v: string) => void;
  dirty: boolean;
}) {
  const t = useTranslations("common");
  const gutter = React.useRef<HTMLDivElement>(null);
  const lines = value.split("\n").length;

  return (
    <div style={s.box}>
      <div style={s.head}>
        <Icon.FileText size={14} />
        <span className="mono" style={s.fileName}>
          {fileName}
        </span>
        {dirty && <Badge color="var(--warn)" bg="var(--warn-bg)">{t("editor.unsaved")}</Badge>}
        <span className="mono" style={s.tokens}>
          {t("editor.tokens", { count: estimateTokens(value) })}
        </span>
      </div>
      <div style={s.editor}>
        <div ref={gutter} className="mono" style={s.gutter} aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <textarea
          className="mono"
          aria-label={fileName}
          value={value}
          spellCheck={false}
          wrap="off"
          onChange={(e) => onChange(e.target.value)}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
          }}
          style={s.textarea}
        />
      </div>
    </div>
  );
}
