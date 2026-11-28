import type { CSSProperties } from "react";

/** Line height shared by the gutter and the textarea so numbers stay aligned. */
const LINE = "21px";

/** Co-located styles for BodyEditor. */
export const s = {
  box: {
    border: "1px solid var(--border-strong)",
    borderRadius: 8,
    background: "var(--bg-elevated)",
    overflow: "hidden",
  } satisfies CSSProperties,
  head: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    padding: "8px 12px",
    borderBottom: "1px solid var(--border)",
    fontSize: 13,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  fileName: { fontWeight: 600, color: "var(--text-primary)" } satisfies CSSProperties,
  tokens: { marginLeft: "auto", fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  editor: { display: "flex", height: 420 } satisfies CSSProperties,
  gutter: {
    overflow: "hidden",
    padding: "12px 8px 12px 12px",
    textAlign: "right",
    color: "var(--text-muted)",
    fontSize: 13,
    lineHeight: LINE,
    userSelect: "none",
    flexShrink: 0,
  } satisfies CSSProperties,
  textarea: {
    flex: 1,
    resize: "none",
    border: "none",
    outline: "none",
    padding: "12px 12px 12px 8px",
    background: "transparent",
    color: "var(--text-primary)",
    fontSize: 13,
    lineHeight: LINE,
    whiteSpace: "pre",
    overflow: "auto",
  } satisfies CSSProperties,
} as const;
