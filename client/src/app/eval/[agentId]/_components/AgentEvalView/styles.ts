import type { CSSProperties } from "react";

export const s = {
  back: { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 13, color: "var(--text-secondary)", textDecoration: "none", marginBottom: 12 } satisfies CSSProperties,
  controls: { display: "flex", gap: 8, alignItems: "center" } satisfies CSSProperties,
  model: { fontSize: 12, fontWeight: 400, color: "var(--text-muted)", background: "var(--bg-hover)", borderRadius: 4, padding: "2px 8px", marginLeft: 6, verticalAlign: "middle" } satisfies CSSProperties,
  banner: { margin: "0 0 16px", padding: "10px 14px", borderRadius: 8, border: "1px solid var(--warn)", background: "var(--bg-elevated)", fontSize: 13 } satisfies CSSProperties,
  cards: { display: "flex", gap: 12, marginBottom: 24 } satisfies CSSProperties,
  card: { flex: 1, background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 9, padding: 18 } satisfies CSSProperties,
  cardLabel: { fontSize: 12, fontWeight: 600, color: "var(--text-muted)", letterSpacing: "0.03em", display: "flex", justifyContent: "space-between" } satisfies CSSProperties,
  value: { fontSize: 32, fontWeight: 700, marginTop: 12 } satisfies CSSProperties,
  pctSign: { fontSize: 16, fontWeight: 400, color: "var(--text-muted)", marginLeft: 2 } satisfies CSSProperties,
  delta: { fontSize: 12, fontWeight: 500, marginLeft: 10 } satisfies CSSProperties,
  heading: { fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "var(--text-muted)", textTransform: "uppercase", display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  panel: { padding: 16, marginBottom: 24 } satisfies CSSProperties,
  panelHead: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 } satisfies CSSProperties,
  legend: { display: "flex", gap: 16, fontSize: 12, color: "var(--text-secondary)" } satisfies CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 6 } satisfies CSSProperties,
  legendLine: { width: 14, height: 2, borderRadius: 1 } satisfies CSSProperties,
} as const;
