import type { CSSProperties } from "react";

/** Co-located styles for SkillHeader. */
export const s = {
  header: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    padding: "16px 28px 0",
    flexShrink: 0,
  } satisfies CSSProperties,
  icon: { color: "var(--accent)" } satisfies CSSProperties,
  title: { fontSize: 18, fontWeight: 700 } satisfies CSSProperties,
  actions: { marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 } satisfies CSSProperties,
  banner: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "12px 28px",
    fontSize: 13,
    color: "var(--text-secondary)",
    background: "var(--crit-bg)",
    borderBottom: "2px solid var(--crit)",
    flexShrink: 0,
  } satisfies CSSProperties,
  bannerIcon: { color: "var(--crit)", flexShrink: 0 } satisfies CSSProperties,
  bannerTitle: { color: "var(--crit)", textTransform: "uppercase", fontWeight: 700 } satisfies CSSProperties,
} as const;
