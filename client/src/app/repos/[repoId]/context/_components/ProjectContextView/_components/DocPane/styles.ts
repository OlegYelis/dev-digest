import type { CSSProperties } from "react";

/** Co-located styles for DocPane. */
export const s = {
  pane: { minWidth: 0, display: "flex", flexDirection: "column" } satisfies CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    gap: 16,
    padding: "14px 28px",
    borderBottom: "1px solid var(--border)",
  } satisfies CSSProperties,
  name: { fontSize: 14, fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" } satisfies CSSProperties,
  toggle: {
    display: "inline-flex",
    padding: 2,
    gap: 2,
    borderRadius: 8,
    border: "1px solid var(--border)",
  } satisfies CSSProperties,
  toggleBtn: (on: boolean): CSSProperties => ({
    border: "none",
    borderRadius: 6,
    padding: "4px 12px",
    fontSize: 12.5,
    fontWeight: on ? 600 : 500,
    cursor: "pointer",
    textTransform: "capitalize",
    color: on ? "var(--text-primary)" : "var(--text-secondary)",
    background: on ? "var(--bg-surface)" : "transparent",
  }),
  usedBy: { marginLeft: "auto", fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  body: { padding: "24px 28px", fontSize: 14, color: "var(--text-primary)" } satisfies CSSProperties,
  editor: { display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" } satisfies CSSProperties,
} as const;
