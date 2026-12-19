import type { CSSProperties } from "react";

/** Co-located styles for DocPreviewDrawer. */
export const s = {
  meta: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 16 } satisfies CSSProperties,
  muted: { fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  toggle: { marginLeft: "auto" } satisfies CSSProperties,
  body: { fontSize: 14, color: "var(--text-primary)" } satisfies CSSProperties,
} as const;
