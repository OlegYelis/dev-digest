/** Finding category → donut color. The PR findings UI has no category color map
    (CategoryTag is icon + muted text), so the palette follows the design. */
export const CATEGORY_COLOR: Record<string, string> = {
  security: "var(--crit)",
  bug: "var(--warn)",
  perf: "#8b5cf6",
  style: "var(--accent)",
  test: "var(--ok)",
};

/** Fallback for categories outside the known set. */
export const OTHER_CATEGORY_COLOR = "var(--text-muted)";
