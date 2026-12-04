import type { CSSProperties } from "react";

export const s = {
  // Opaque page background so code scrolling under the sticky header doesn't show through.
  headWrap: {
    position: "sticky",
    // Stick right under the sticky PR header (it publishes its height); 0 when absent.
    top: "var(--pr-header-h, 0px)",
    zIndex: 4, // above code rows, below the PR header (zIndex 5)
    background: "var(--bg-primary)",
    padding: "6px 0",
    display: "flex",
    alignItems: "center",
    gap: 8,
  } satisfies CSSProperties,
  filesBtn: {
    width: 22,
    height: 22,
    display: "inline-grid",
    placeItems: "center",
    flexShrink: 0,
    borderRadius: 5,
    border: "1px solid var(--border)",
    background: "transparent",
    color: "var(--text-secondary)",
    cursor: "pointer",
  } satisfies CSSProperties,
  head: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "6px 4px",
    border: "none",
    background: "transparent",
    color: "var(--text-primary)",
    cursor: "pointer",
    textAlign: "left",
  } satisfies CSSProperties,
  square: (color: string): CSSProperties => ({
    width: 10,
    height: 10,
    borderRadius: 2,
    background: color,
    flexShrink: 0,
  }),
  label: { fontSize: 14, fontWeight: 600 } satisfies CSSProperties,
  subtitle: { fontSize: 12.5, color: "var(--text-muted)", flex: 1, minWidth: 0 } satisfies CSSProperties,
  right: { display: "inline-flex", alignItems: "center", gap: 12, fontSize: 12.5 } satisfies CSSProperties,
  // Count takes the dot's colour (worst severity in the group).
  flagged: (color: string): CSSProperties => ({
    display: "inline-flex",
    alignItems: "center",
    gap: 5,
    lineHeight: 1,
    color,
    fontWeight: 600,
  }),
  // Same size as the file-card dot (diff-viewer `findingsDot`).
  // Flex centres on the line box (incl. descender space); digits sit higher, so lift the dot to their optical centre.
  dot: (color: string): CSSProperties => ({
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: color,
    flexShrink: 0,
    transform: "translateY(-0.12em)",
  }),
  count: { color: "var(--text-muted)" } satisfies CSSProperties,
  body: { marginTop: 6 } satisfies CSSProperties,
} as const;
