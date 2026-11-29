import type { CSSProperties } from "react";

const banner: CSSProperties = {
  display: "flex",
  gap: 10,
  alignItems: "flex-start",
  padding: "12px 14px",
  borderRadius: 8,
  marginBottom: 16,
  fontSize: 13,
  lineHeight: 1.5,
};

/** Co-located styles for CreateSkillModal. */
export const s = {
  footer: { display: "flex", gap: 10, justifyContent: "flex-end" } satisfies CSSProperties,
  body: { padding: 24 } satisfies CSSProperties,
  warn: { ...banner, color: "var(--warn)", background: "var(--warn-bg)" } as CSSProperties,
  crit: {
    ...banner,
    color: "var(--crit)",
    background: "var(--crit-bg)",
    border: "1px solid var(--crit)",
  } as CSSProperties,
  bannerIcon: { flexShrink: 0, marginTop: 2 } satisfies CSSProperties,
  rules: { margin: "6px 0 0", paddingLeft: 18 } satisfies CSSProperties,
  ignored: { margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
} as const;
