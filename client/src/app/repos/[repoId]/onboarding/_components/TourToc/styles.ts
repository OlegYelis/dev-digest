import type { CSSProperties } from "react";

export const s = {
  nav: { position: "sticky", top: 24, display: "flex", flexDirection: "column", gap: 4 } satisfies CSSProperties,
  label: {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    color: "var(--text-muted)",
    marginBottom: 8,
  } satisfies CSSProperties,
  item: {
    background: "none",
    border: "none",
    borderLeft: "2px solid",
    borderLeftColor: "transparent",
    textAlign: "left",
    padding: "6px 12px",
    fontSize: 13,
    cursor: "pointer",
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  active: { borderLeftColor: "var(--accent)", color: "var(--text-primary)" } satisfies CSSProperties,
} as const;
