import type { CSSProperties } from "react";

/** Co-located styles for ProjectContextView. */
export const s = {
  layout: {
    display: "grid",
    gridTemplateColumns: "280px minmax(0, 1fr)",
    minHeight: "calc(100vh - 56px)",
  } satisfies CSSProperties,
  center: { gridColumn: "1 / -1", padding: 24 } satisfies CSSProperties,
} as const;
