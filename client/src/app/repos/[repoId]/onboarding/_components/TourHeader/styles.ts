import type { CSSProperties } from "react";

export const s = {
  row: { display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 } satisfies CSSProperties,
  h1: { margin: 0, fontSize: 24, fontWeight: 600 } satisfies CSSProperties,
  repo: { fontFamily: "var(--font-mono)", color: "var(--accent-text)" } satisfies CSSProperties,
  muted: { margin: "4px 0 0", fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
  actions: { display: "flex", alignItems: "center", gap: 8, flexShrink: 0 } satisfies CSSProperties,
} as const;
