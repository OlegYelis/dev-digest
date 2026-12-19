import type { CSSProperties } from "react";

export const s = {
  list: { display: "flex", flexDirection: "column", gap: 14, margin: "12px 0 0", padding: 0, listStyle: "none" } satisfies CSSProperties,
  item: { display: "flex", alignItems: "flex-start", gap: 12 } satisfies CSSProperties,
  badge: {
    width: 24,
    height: 24,
    borderRadius: 99,
    background: "var(--accent-bg)",
    color: "var(--accent-text)",
    fontSize: 12,
    fontWeight: 600,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  } satisfies CSSProperties,
  text: { minWidth: 0, overflowWrap: "anywhere" } satisfies CSSProperties,
  path: { fontSize: 13, color: "var(--text-primary)" } satisfies CSSProperties,
  note: { marginTop: 2, fontSize: 12.5, color: "var(--text-muted)" } satisfies CSSProperties,
  meta: { marginTop: 2, fontSize: 11.5, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
