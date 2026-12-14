import type { CSSProperties } from "react";

export const s = {
  body: { padding: "20px 24px 16px" } as CSSProperties,
  headers: { position: "relative", height: 18, marginBottom: 6 } as CSSProperties,
  header: {
    position: "absolute",
    top: 0,
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  } as CSSProperties,
  scroll: { overflow: "auto" } as CSSProperties,
  svg: { display: "block" } as CSSProperties,
  legend: {
    display: "flex",
    gap: 18,
    fontSize: 11.5,
    color: "var(--text-muted)",
    marginTop: 14,
  } as CSSProperties,
  legendItem: { display: "inline-flex", alignItems: "center", gap: 6 } as CSSProperties,
  swatch: { width: 10, height: 10, borderRadius: 3, borderWidth: 1.5, borderStyle: "solid" } as CSSProperties,
  empty: { margin: 0, padding: "40px 24px", textAlign: "center", fontSize: 13, color: "var(--text-muted)" } as CSSProperties,
} as const;
