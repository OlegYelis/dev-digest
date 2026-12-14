import type { CSSProperties } from "react";

/** Co-located styles for EditDiffBlock. */
export const s = {
  block: {
    margin: "24px 28px",
    border: "1px solid var(--border)",
    borderRadius: 8,
    overflow: "hidden",
  } satisfies CSSProperties,
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: "10px 16px",
    borderBottom: "1px solid var(--border)",
    fontSize: 13,
  } satisfies CSSProperties,
  note: { color: "var(--warn)", fontSize: 12 } satisfies CSSProperties,
} as const;
