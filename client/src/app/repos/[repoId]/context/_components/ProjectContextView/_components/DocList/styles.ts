import type { CSSProperties } from "react";

/** Co-located styles for DocList. */
export const s = {
  pane: {
    display: "flex",
    flexDirection: "column",
    borderRight: "1px solid var(--border)",
    minWidth: 0,
  } satisfies CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    padding: "16px 16px 8px",
  } satisfies CSSProperties,
  title: {
    fontSize: 11,
    fontWeight: 600,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "var(--text-muted)",
  } satisfies CSSProperties,
  list: { flex: 1, overflowY: "auto", padding: "4px 8px" } satisfies CSSProperties,
  row: (active: boolean): CSSProperties => ({
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    padding: "8px 10px",
    border: "none",
    borderRadius: 6,
    cursor: "pointer",
    textAlign: "left",
    fontSize: 13,
    color: active ? "var(--text-primary)" : "var(--text-secondary)",
    background: active ? "var(--bg-surface)" : "transparent",
  }),
  text: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 } satisfies CSSProperties,
  dir: {
    fontSize: 11,
    color: "var(--text-muted)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  } satisfies CSSProperties,
  tag: { textTransform: "uppercase", flexShrink: 0 } satisfies CSSProperties,
  name: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  } satisfies CSSProperties,
  edited: { fontSize: 11, color: "var(--warn)" } satisfies CSSProperties,
  footer: {
    padding: "12px 16px",
    borderTop: "1px solid var(--border)",
    fontSize: 12,
    color: "var(--text-muted)",
    display: "flex",
    flexDirection: "column",
    gap: 4,
  } satisfies CSSProperties,
} as const;
