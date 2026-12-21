import type { CSSProperties } from "react";

/** Co-located styles for the agent Evals tab. */
export const s = {
  head: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 } satisfies CSSProperties,
  title: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.08em", display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  link: { fontSize: 12, fontFamily: "var(--font-mono, monospace)", color: "var(--text-muted)", textDecoration: "none" } satisfies CSSProperties,
  cards: { display: "flex", gap: 12, marginBottom: 28 } satisfies CSSProperties,
  card: { flex: 1, background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 9, padding: 18 } satisfies CSSProperties,
  label: { fontSize: 11, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.08em" } satisfies CSSProperties,
  value: { fontSize: 26, fontWeight: 600, marginTop: 6, color: "var(--text-primary)" } satisfies CSSProperties,
  delta: { fontSize: 13, fontWeight: 500, marginLeft: 10 } satisfies CSSProperties,
} as const;
