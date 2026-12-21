import type { CSSProperties } from "react";

export const s = {
  section: { marginTop: 24 } satisfies CSSProperties,
  heading: { fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", color: "var(--text-muted)", textTransform: "uppercase", marginBottom: 10, display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  status: { fontSize: 13, color: "var(--text-secondary)", marginBottom: 12 } satisfies CSSProperties,
  agents: { display: "flex", flexDirection: "column", gap: 10 } satisfies CSSProperties,
  agentRow: { display: "grid", gridTemplateColumns: "36px minmax(0,1.4fr) 90px repeat(3, 72px) 24px", alignItems: "center", gap: 16, padding: "14px 16px", background: "var(--bg-elevated)", border: "1px solid var(--border)", borderRadius: 9, color: "inherit", textDecoration: "none" } satisfies CSSProperties,
  tile: { width: 36, height: 36, borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center", background: "var(--accent-bg)", color: "var(--accent-text)" } satisfies CSSProperties,
  model: { fontSize: 11, fontWeight: 400, color: "var(--text-muted)", background: "var(--bg-hover)", borderRadius: 4, padding: "1px 6px", marginLeft: 4 } satisfies CSSProperties,
  metricValue: { fontSize: 20, fontWeight: 700 } satisfies CSSProperties,
  date: { color: "var(--text-secondary)", fontSize: 12 } satisfies CSSProperties,
  name: { fontWeight: 600, fontSize: 14 } satisfies CSSProperties,
  sub: { fontSize: 12, color: "var(--text-muted)", marginTop: 2 } satisfies CSSProperties,
  metric: { display: "flex", flexDirection: "column", gap: 2, fontSize: 10, letterSpacing: "0.06em", color: "var(--text-muted)" } satisfies CSSProperties,
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 } satisfies CSSProperties,
  th: { textAlign: "left", fontSize: 11, color: "var(--text-muted)", fontWeight: 600, padding: "10px 16px" } satisfies CSSProperties,
  td: { padding: "10px 16px", borderTop: "1px solid var(--border)" } satisfies CSSProperties,
  empty: { padding: 24, color: "var(--text-secondary)", fontSize: 14 } satisfies CSSProperties,
} as const;
