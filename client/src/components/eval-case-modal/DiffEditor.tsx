/* DiffEditor — editable unified diff with highlighting: a colored <pre> mirror under a transparent textarea.
   Text is rendered as plain text nodes only (never HTML). */
"use client";

import React from "react";
import { diffLineKind } from "./helpers";
import { s } from "./styles";

export function DiffEditor({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  placeholder: string;
}) {
  const mirror = React.useRef<HTMLDivElement>(null);
  const lines = React.useMemo(() => value.split("\n"), [value]);
  return (
    <div style={s.diffWrap}>
      <div ref={mirror} aria-hidden style={s.diffMirror}>
        <div style={s.diffInner}>
          {lines.map((l, i) => (
            <div key={i} style={s.diffLine(diffLineKind(l))}>
              {l || " "}
            </div>
          ))}
        </div>
      </div>
      <textarea
        aria-label={label}
        style={s.diffInput}
        wrap="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (mirror.current) {
            mirror.current.scrollTop = e.currentTarget.scrollTop;
            mirror.current.scrollLeft = e.currentTarget.scrollLeft;
          }
        }}
      />
    </div>
  );
}
