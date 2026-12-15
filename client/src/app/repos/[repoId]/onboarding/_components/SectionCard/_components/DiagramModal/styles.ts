import type { CSSProperties } from "react";

export const s = {
  title: { display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  name: { flex: 1 } satisfies CSSProperties,
  pct: {
    minWidth: 48,
    textAlign: "center",
    fontSize: 12,
    fontWeight: 500,
    color: "var(--text-secondary)",
    background: "none",
    border: 0,
    cursor: "pointer",
  } satisfies CSSProperties,
  body: { padding: 24 } satisfies CSSProperties,
} as const;
