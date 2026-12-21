/* EvalMetricBar — thin bar + integer percent for a 0..1 eval metric; null → "—" with an empty bar. */

/** One colour per metric, shared by bars, sparklines, deltas and the trend chart. */
export const METRIC_COLOR = {
  recall: "var(--accent)",
  precision: "var(--ok)",
  citation_accuracy: "var(--warn)",
} as const;

/** 0..1 → "83%" (integer); null → "—". */
export function formatPct(v: number | null | undefined): string {
  return v == null ? "—" : `${Math.round(v * 100)}%`;
}

/** 0..1 → "82" (the "%" sign is rendered smaller by the caller); null → "—". */
export const pctNumber = (v: number | null | undefined): string => (v == null ? "—" : String(Math.round(v * 100)));

/** Delta in points (NFR-8): "▲4pt" green, "▼2pt" red, "0pt" muted; null → nothing. */
export function deltaView(d: number | null | undefined): { text: string; color: string } | null {
  if (d == null) return null;
  if (d === 0) return { text: "0pt", color: "var(--text-muted)" };
  return { text: `${d > 0 ? "▲" : "▼"}${Math.abs(d)}pt`, color: d > 0 ? "var(--ok)" : "var(--crit)" };
}

/** ISO timestamp → "2026-05-29 09:14" (local time). sv-SE already prints this shape. */
export function formatRunDate(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone }).format(new Date(iso));
}

export function EvalMetricBar({ value, color = METRIC_COLOR.recall }: { value: number | null | undefined; color?: string }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(100, Math.round(value * 100)));
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
      <span aria-hidden style={{ width: 56, height: 6, borderRadius: 3, background: "var(--bg-hover)", overflow: "hidden" }}>
        <span style={{ display: "block", width: `${pct}%`, height: "100%", background: color }} />
      </span>
      <span className="mono" style={{ fontSize: 12, minWidth: 34, color: "var(--text-secondary)" }}>
        {formatPct(value)}
      </span>
    </span>
  );
}
