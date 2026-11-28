import type { CSSProperties } from "react";

/** Co-located styles for ImportSkillDrawer. */
export const s = {
  footer: { display: "flex", gap: 10, justifyContent: "flex-end" } satisfies CSSProperties,
  banner: {
    display: "flex",
    gap: 10,
    alignItems: "flex-start",
    padding: "12px 14px",
    borderRadius: 8,
    marginBottom: 20,
    fontSize: 13,
    lineHeight: 1.5,
    color: "var(--warn)",
    background: "var(--warn-bg)",
  } satisfies CSSProperties,
  bannerIcon: { flexShrink: 0, marginTop: 2 } satisfies CSSProperties,
  error: { color: "var(--crit)", fontSize: 13, marginTop: 8 } satisfies CSSProperties,
  body: {
    maxHeight: 320,
    overflow: "auto",
    padding: "12px 16px",
    borderRadius: 8,
    border: "1px solid var(--border)",
    background: "var(--bg-elevated)",
    fontSize: 14,
  } satisfies CSSProperties,
  ignored: { margin: 0, paddingLeft: 18, fontSize: 13, color: "var(--text-secondary)" } satisfies CSSProperties,
} as const;
