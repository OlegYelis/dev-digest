import type { CSSProperties } from "react";

export const s = {
  head: { display: "flex", alignItems: "center", gap: 12, marginBottom: 10 } satisfies CSSProperties,
  title: { fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  count: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { textAlign: "left", textTransform: "uppercase", letterSpacing: "0.06em", fontSize: 11, color: "var(--text-muted)", fontWeight: 600, padding: "10px 16px" } satisfies CSSProperties,
  date: { color: "var(--text-secondary)", fontSize: 12 } satisfies CSSProperties,
  td: { padding: "10px 16px", borderTop: "1px solid var(--border)" } satisfies CSSProperties,
  hidden: { position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap" } satisfies CSSProperties,
  empty: { padding: 24, color: "var(--text-secondary)", fontSize: 14 } satisfies CSSProperties,
} as const;
