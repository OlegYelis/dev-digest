import type { CSSProperties } from "react";

export const s = {
  // BriefBanner
  bannerWrap: { position: "relative" } satisfies CSSProperties,
  card: { position: "relative" } satisfies CSSProperties,
  /** Icon-only refresh, top right; `withScore` shifts it left of the verdict banner's score column. */
  refresh: (withScore: boolean): CSSProperties => ({
    position: "absolute",
    top: 12,
    right: withScore ? 110 : 12,
    zIndex: 1,
  }),
  /** Pending skeleton stops short of the refresh button instead of running under it. */
  pendingBody: { paddingRight: 40 } satisfies CSSProperties,
  summary: {
    margin: 0,
    paddingRight: 40,
    fontSize: 14,
    lineHeight: 1.55,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  muted: { margin: "0 0 10px", fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
  meta: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginTop: 10 } satisfies CSSProperties,
  missing: { margin: "10px 0 0", fontSize: 12, color: "var(--text-muted)" } satisfies CSSProperties,
  error: { margin: "10px 0 0", fontSize: 12, color: "var(--warn)" } satisfies CSSProperties,
  // BriefRiskAreas
  riskList: { display: "grid", gap: 8, marginTop: 10 } satisfies CSSProperties,
  riskBox: {
    maxWidth: "100%",
    border: "1px solid var(--border)",
    borderRadius: 8,
    background: "var(--bg-surface)",
  } satisfies CSSProperties,
  riskRow: { display: "flex", alignItems: "stretch" } satisfies CSSProperties,
  riskMain: { flex: 1, minWidth: 0, padding: "8px 12px" } satisfies CSSProperties,
  riskTitle: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    fontSize: 13,
    fontWeight: 600,
    color: "var(--text-primary)",
  } satisfies CSSProperties,
  riskToggle: {
    display: "grid",
    placeItems: "center",
    padding: "0 10px",
    borderLeft: "1px solid var(--border)",
    color: "var(--text-muted)",
    background: "transparent",
    cursor: "pointer",
  } satisfies CSSProperties,
  chevron: (open: boolean): CSSProperties => ({
    display: "inline-flex",
    transform: open ? "rotate(180deg)" : undefined,
  }),
  explanation: {
    margin: 0,
    padding: "8px 12px 10px",
    borderTop: "1px solid var(--border)",
    fontSize: 12.5,
    lineHeight: 1.5,
    color: "var(--text-secondary)",
  } satisfies CSSProperties,
  link: {
    display: "inline-flex",
    maxWidth: "100%",
    minWidth: 0,
    padding: 0,
    border: 0,
    background: "transparent",
    color: "var(--accent-text)",
    fontSize: 12,
    cursor: "pointer",
    textAlign: "left",
  } satisfies CSSProperties,
  pathDir: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } satisfies CSSProperties,
  pathFile: { flexShrink: 0, whiteSpace: "nowrap" } satisfies CSSProperties,
  // ReviewFocusCard
  focusHeader: { display: "flex", alignItems: "center", gap: 10, marginBottom: 14 } satisfies CSSProperties,
  /** Mirrors SectionLabel's built-in 14px bottom margin so center alignment lines the badge up with the label text. */
  focusBadge: { marginBottom: 14 } satisfies CSSProperties,
  focusList: { listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 16 } satisfies CSSProperties,
  focusRow: {
    display: "flex",
    alignItems: "baseline",
    gap: 8,
    fontSize: 13,
    color: "var(--text-secondary)",
    lineHeight: 1.4,
  } satisfies CSSProperties,
  bullet: { fontSize: 9, color: "var(--accent-text)", flexShrink: 0 } satisfies CSSProperties,
  focusLink: {
    padding: 0,
    border: 0,
    background: "transparent",
    color: "var(--accent-text)",
    fontSize: 13,
    cursor: "pointer",
  } satisfies CSSProperties,
  empty: { margin: 0, fontSize: 13, color: "var(--text-muted)" } satisfies CSSProperties,
} as const;
