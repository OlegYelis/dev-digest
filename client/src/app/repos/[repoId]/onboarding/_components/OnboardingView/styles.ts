import type { CSSProperties } from "react";

export const s = {
  layout: {
    display: "grid",
    gridTemplateColumns: "220px minmax(0, 1fr)",
    gap: 32,
    padding: "24px 32px",
    alignItems: "start",
  } satisfies CSSProperties,
  main: { display: "flex", flexDirection: "column", gap: 24, minWidth: 0 } satisfies CSSProperties,
  center: { gridColumn: "1 / -1", padding: 24 } satisfies CSSProperties,
} as const;
