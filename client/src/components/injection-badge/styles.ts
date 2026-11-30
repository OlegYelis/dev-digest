import type { CSSProperties } from "react";

/** Co-located styles for InjectionBadge. */
export const s = {
  // Shrinks far faster than its siblings, so a tight row truncates the badge before the name.
  wrap: { display: "inline-flex", flex: "0 1000 auto", minWidth: 0 } satisfies CSSProperties,
  badge: { minWidth: 0, maxWidth: "100%" } satisfies CSSProperties,
  icon: { flexShrink: 0 } satisfies CSSProperties,
  text: { overflow: "hidden", textOverflow: "ellipsis" } satisfies CSSProperties,
} as const;
