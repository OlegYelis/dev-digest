import type { CSSProperties } from "react";

/** Co-located styles for DiffTab. */
export const s = {
  summaryRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
    margin: "4px 0 12px",
    fontSize: 13,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  summaryText: { display: "inline-flex", alignItems: "center", gap: 10, flexWrap: "wrap" } satisfies CSSProperties,
  muted: { color: "var(--text-muted)" } satisfies CSSProperties,
  addText: { color: "var(--code-add-text)" } satisfies CSSProperties,
  delText: { color: "var(--code-del-text)" } satisfies CSSProperties,
  // Always rendered with a small-button height so the header doesn't jump when toggles come and go.
  toggles: { display: "inline-flex", alignItems: "center", gap: 6, minHeight: 27 } satisfies CSSProperties,
  notInDiff: { margin: "0 0 12px", fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
  groups: { display: "flex", flexDirection: "column", gap: 16 } satisfies CSSProperties,
} as const;
