"use client";

import React from "react";
import { lineDiff } from "./helpers";
import { s } from "./styles";

const PREFIX = { add: "+ ", del: "- ", same: "  " } as const;

/** Monospace `+`/`-` line diff of oldText → newText; `identicalLabel` is shown when nothing changed. */
export function LineDiff({
  oldText,
  newText,
  identicalLabel,
  prefix = true,
}: {
  oldText: string;
  newText: string;
  identicalLabel: string;
  /** `+`/`-` markers before each line; off when colour alone carries the change. */
  prefix?: boolean;
}) {
  const lines = React.useMemo(() => lineDiff(oldText, newText), [oldText, newText]);
  const changed = lines.some((l) => l.kind !== "same");
  return (
    <div className="mono" style={s.body}>
      {!changed && <div style={s.empty}>{identicalLabel}</div>}
      {lines.map((l, i) => (
        <div key={i} data-kind={l.kind} style={s.line(l.kind)}>
          {prefix && PREFIX[l.kind]}
          {l.text}
        </div>
      ))}
    </div>
  );
}
