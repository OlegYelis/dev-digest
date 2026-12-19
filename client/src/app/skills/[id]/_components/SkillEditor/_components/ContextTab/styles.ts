import type { CSSProperties } from "react";

/** Co-located styles for the skill ContextTab. */
export const s = {
  serialized: { maxWidth: 1000, marginTop: 20 } satisfies CSSProperties,
  pre: {
    margin: 0,
    padding: "12px 16px",
    fontSize: 12.5,
    lineHeight: 1.7,
    whiteSpace: "pre-wrap",
    color: "var(--text-secondary)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
  } satisfies CSSProperties,
};
