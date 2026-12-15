import type { CSSProperties } from "react";

export const s = {
  card: {
    background: "var(--bg-elevated)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    padding: 20,
    scrollMarginTop: 16,
  } satisfies CSSProperties,
  header: { display: "flex", alignItems: "center", gap: 12 } satisfies CSSProperties,
  tile: {
    width: 32,
    height: 32,
    borderRadius: 8,
    background: "var(--accent-bg)",
    color: "var(--accent-text)",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  } satisfies CSSProperties,
  title: { flex: 1, margin: 0, fontSize: 16, fontWeight: 600 } satisfies CSSProperties,
  chevron: {
    background: "none",
    border: "none",
    padding: 6,
    cursor: "pointer",
    color: "var(--text-muted)",
    display: "inline-flex",
  } satisfies CSSProperties,
  body: { marginTop: 16, fontSize: 14, color: "var(--text-secondary)" } satisfies CSSProperties,
  muted: { margin: "0 0 12px", fontSize: 12.5, color: "var(--text-muted)" } satisfies CSSProperties,
  diagram: { marginTop: 12 } satisfies CSSProperties,
  diagramZoom: { padding: 24 } satisfies CSSProperties,
} as const;
