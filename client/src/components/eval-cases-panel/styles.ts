import type { CSSProperties } from "react";

/** Co-located styles for EvalCasesPanel. */
export const s = {
  head: { display: "flex", alignItems: "center", gap: 10, marginBottom: 12 } satisfies CSSProperties,
  title: { fontSize: 15, fontWeight: 600, marginRight: "auto", display: "flex", alignItems: "center", gap: 10 } satisfies CSSProperties,
  list: { display: "flex", flexDirection: "column", gap: 8 } satisfies CSSProperties,
  row: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "12px 16px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
  } satisfies CSSProperties,
  text: { display: "flex", flexDirection: "column", gap: 2, minWidth: 0, marginRight: "auto" } satisfies CSSProperties,
  name: { fontSize: 14, fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } satisfies CSSProperties,
  sub: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  dot: { width: 10, height: 10, borderRadius: "50%", background: "var(--text-muted)", flexShrink: 0, margin: "0 3px" } satisfies CSSProperties,
  muted: { color: "var(--text-muted)", fontSize: 13 } satisfies CSSProperties,
  actions: { display: "flex", gap: 2 } satisfies CSSProperties,
} as const;
