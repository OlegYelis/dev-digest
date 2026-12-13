export type GraphColumn = "symbol" | "caller" | "endpoint" | "cron";

export const COLUMNS: GraphColumn[] = ["symbol", "caller", "endpoint", "cron"];
export const NODE_W: Record<GraphColumn, number> = { symbol: 190, caller: 230, endpoint: 210, cron: 150 };
export const NODE_H: Record<GraphColumn, number> = { symbol: 32, caller: 44, endpoint: 32, cron: 32 };
/** Fixed row pitch per column (callers are taller: two text lines). */
export const ROW_H: Record<GraphColumn, number> = { symbol: 44, caller: 56, endpoint: 44, cron: 44 };
export const COL_GAP = 80;
export const PAD = 8;
export const MAX_LABEL = 26;
export const DIM_OPACITY = 0.25;

/** Colours come from existing CSS variables only. */
export const COLOR: Record<GraphColumn, string> = {
  symbol: "var(--accent)",
  caller: "var(--border-strong)",
  endpoint: "var(--ok)",
  cron: "var(--warn)",
};
