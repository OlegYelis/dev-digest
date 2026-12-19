import type { CSSProperties } from "react";

export const s = {
  list: { display: "flex", flexDirection: "column", gap: 8, margin: "12px 0 0", padding: 0, listStyle: "none" } satisfies CSSProperties,
  row: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 14px",
    background: "var(--bg-surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
  } satisfies CSSProperties,
  icon: { color: "var(--text-muted)", flexShrink: 0 } satisfies CSSProperties,
  text: { flex: 1, minWidth: 0, fontSize: 13, overflowWrap: "anywhere" } satisfies CSSProperties,
  path: { color: "var(--text-primary)" } satisfies CSSProperties,
  note: { color: "var(--text-muted)" } satisfies CSSProperties,
  open: {
    flexShrink: 0,
    fontSize: 12,
    padding: "3px 10px",
    border: "1px solid var(--border-strong)",
    borderRadius: 6,
    color: "var(--text-primary)",
    textDecoration: "none",
  } satisfies CSSProperties,
} as const;
