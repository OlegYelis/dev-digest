import type { CSSProperties } from "react";

export const s = {
  // Label, banner and the Intent|Blast row share one block wrapper so the parent's 24px flex gap
  // doesn't apply; the 16px top margin collapses with SectionLabel's 14px to match the row's 16px column gap.
  brief: { margin: "16px 0" } satisfies CSSProperties,
  focus: { marginBottom: 20 } satisfies CSSProperties,
  topRow: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", // minmax(0): wide SVG graph must scroll, not widen its column
    gap: 16,
    alignItems: "start",
    marginBottom: 20,
  } satisfies CSSProperties,
  descriptionBox: {
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    padding: 18,
    fontSize: 14,
    color: "var(--text-secondary)",
    whiteSpace: "pre-wrap",
    lineHeight: 1.55,
  } satisfies CSSProperties,
} as const;
