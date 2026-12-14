import type { CSSProperties } from "react";

export const s = {
  row: { display: "flex", gap: 12, padding: "10px 14px" } as CSSProperties,
  rail: { display: "flex", flexDirection: "column", alignItems: "center", paddingTop: 3 } as CSSProperties,
  dot: { width: 8, height: 8, borderRadius: 99, background: "var(--text-muted)", border: "2px solid var(--bg-elevated)" } as CSSProperties,
  line: { width: 1, flex: 1, background: "var(--border)", marginTop: 2 } as CSSProperties,
  body: { flex: 1, minWidth: 0 } as CSSProperties,
  // Inline flow (not flex-wrap): a long title continues right after `#N` and wraps under it.
  titleRow: { lineHeight: 1.45 } as CSSProperties,
  num: { fontSize: 12, color: "var(--accent-text)", marginRight: 8 } as CSSProperties,
  title: { fontSize: 13, fontWeight: 600 } as CSSProperties,
  meta: { display: "flex", alignItems: "center", gap: 8, margin: "4px 0 6px", fontSize: 11.5, color: "var(--text-muted)" } as CSSProperties,
  notes: { fontSize: 12.5, lineHeight: 1.5, color: "var(--text-secondary)" } as CSSProperties,
} as const;
