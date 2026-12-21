/* LineChart — multi-series line chart on Recharts. */
import React from "react";
import {
  LineChart as RLineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  ReferenceLine,
  Tooltip,
} from "recharts";

export interface ChartSeries {
  name: string;
  color: string;
  /** null = gap (not connected). */
  data: (number | null)[];
}

/** Evenly spaced ticks across [min, max]: 0.1 steps for a tight range, else 0.2. */
export function evenTicks(min: number, max: number): number[] {
  const step = max - min <= 0.5 ? 0.1 : 0.2;
  const n = Math.ceil((max - min) / step - 1e-9);
  // Counted down from max so the top gridline is always labelled; the floor is included even when off-step.
  const ticks = Array.from({ length: n + 1 }, (_, i) => +Math.max(min, max - i * step).toFixed(2));
  return [...new Set(ticks)].reverse();
}

export function LineChart({
  series,
  w,
  h = 200,
  yMin = 0.6,
  yMax = 1.0,
  renderTooltip,
  boundaries,
}: {
  series: ChartSeries[];
  /** Max width in px; omit to fill the container. */
  w?: number;
  h?: number;
  yMin?: number;
  yMax?: number;
  /** Tooltip body for the point index; omit for no tooltip. */
  renderTooltip?: (i: number) => React.ReactNode;
  /** Point indexes drawn as vertical marker lines. */
  boundaries?: number[];
}) {
  const n = series[0]?.data.length ?? 0;
  const rows = Array.from({ length: n }, (_, i) => {
    const row: Record<string, number | null> = { i };
    series.forEach((s) => {
      row[s.name] = s.data[i] ?? null;
    });
    return row;
  });
  return (
    <div style={{ width: "100%", maxWidth: w, height: h }}>
      <ResponsiveContainer width="100%" height="100%">
        <RLineChart data={rows} margin={{ top: 14, right: 14, bottom: 14, left: -10 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="i" hide />
          <YAxis
            domain={[yMin, yMax]}
            ticks={evenTicks(yMin, yMax)}
            interval={0}
            tick={{ fontSize: 12, fill: "var(--text-muted)" }}
            tickFormatter={(v: number) => v.toFixed(1)}
            axisLine={false}
            tickLine={false}
            width={38}
          />
          {renderTooltip && (
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.length ? (
                  <div className="card" style={{ padding: 8, fontSize: 12 }}>
                    {renderTooltip(Number(payload[0]!.payload.i))}
                  </div>
                ) : null
              }
            />
          )}
          {boundaries?.map((b) => (
            <ReferenceLine key={b} x={b} stroke="var(--text-muted)" strokeDasharray="4 3" data-testid="chart-boundary" />
          ))}
          {series.map((s) => (
            <Line
              key={s.name}
              type="linear"
              dataKey={s.name}
              stroke={s.color}
              strokeWidth={2}
              dot={({ cx, cy, index, key }: { cx?: number; cy?: number; index?: number; key?: string }) =>
                index === n - 1 && cx != null && cy != null ? (
                  <circle key={key} cx={cx} cy={cy} r={3.5} fill={s.color} />
                ) : (
                  <g key={key} />
                )
              }
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </RLineChart>
      </ResponsiveContainer>
    </div>
  );
}
