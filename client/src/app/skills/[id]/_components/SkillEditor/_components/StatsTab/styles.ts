import type { CSSProperties } from "react";

/** Co-located styles for StatsTab. */
export const s = {
  tiles: { display: "flex", gap: 14 } satisfies CSSProperties,
  acceptTile: { flex: 1, position: "relative", display: "flex" } satisfies CSSProperties,
  ring: { position: "absolute", top: 14, right: 14 } satisfies CSSProperties,
  note: { fontSize: 12, color: "var(--text-muted)", margin: "10px 0 20px" } satisfies CSSProperties,
  sections: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 } satisfies CSSProperties,
  agentRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 12px",
    border: "1px solid var(--border)",
    borderRadius: 7,
    marginTop: 8,
    fontSize: 14,
    fontWeight: 600,
  } satisfies CSSProperties,
  agentIcon: { color: "var(--accent)" } satisfies CSSProperties,
  agentName: { flex: 1 } satisfies CSSProperties,
  muted: { fontSize: 13, color: "var(--text-muted)", marginTop: 8 } satisfies CSSProperties,
  donut: { marginTop: 12 } satisfies CSSProperties,
} as const;
