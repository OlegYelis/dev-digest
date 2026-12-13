import type { CSSProperties } from "react";

export const s = {
  root: { border: "1px solid var(--border)", borderRadius: 7, overflow: "hidden" } as CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: "9px 12px",
    cursor: "pointer",
    border: "none",
    color: "inherit",
    font: "inherit",
    textAlign: "left",
  } as CSSProperties,
  icon: { color: "var(--text-muted)" } as CSSProperties,
  title: { fontSize: 12.5, fontWeight: 600 } as CSSProperties,
  chevron: { marginLeft: "auto", color: "var(--text-muted)", transition: "transform .15s" } as CSSProperties,
  body: { borderTop: "1px solid var(--border)", padding: "4px 0" } as CSSProperties,
  text: { margin: 0, padding: "8px 14px", fontSize: 13, color: "var(--text-muted)" } as CSSProperties,
} as const;
