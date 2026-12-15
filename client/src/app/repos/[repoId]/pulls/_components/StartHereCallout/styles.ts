import type { CSSProperties } from "react";

export const s = {
  root: {
    display: "flex",
    alignItems: "center",
    gap: 6,
    padding: "0 32px",
    fontSize: 13,
    color: "var(--text-muted)",
  } satisfies CSSProperties,
  link: {
    display: "inline-flex",
    alignItems: "center",
    gap: 4,
    color: "var(--accent-text)",
    fontWeight: 550,
  } satisfies CSSProperties,
};
