import type { CSSProperties } from "react";
import type { DiffLine } from "../../helpers";

const LINE_COLOR: Record<DiffLine["kind"], { color: string; bg: string }> = {
  add: { color: "var(--ok)", bg: "var(--ok-bg)" },
  del: { color: "var(--crit)", bg: "var(--crit-bg)" },
  same: { color: "var(--text-secondary)", bg: "transparent" },
};

/** Co-located styles for VersionDiffModal. */
export const s = {
  body: { padding: "12px 0", fontSize: 13, lineHeight: "20px" } satisfies CSSProperties,
  line: (kind: DiffLine["kind"]): CSSProperties => ({
    padding: "0 24px",
    whiteSpace: "pre-wrap",
    color: LINE_COLOR[kind].color,
    background: LINE_COLOR[kind].bg,
  }),
  empty: { padding: "12px 24px", color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
