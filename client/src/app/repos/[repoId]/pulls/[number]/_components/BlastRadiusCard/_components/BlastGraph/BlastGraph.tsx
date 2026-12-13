"use client";

import React, { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { BlastRadius } from "@/lib/types";
import { COLOR, COLUMNS, DIM_OPACITY } from "./constants";
import { connected, layoutGraph } from "./helpers";
import { s } from "./styles";

const COUNT_KEY = { symbol: "symbols", caller: "callers", endpoint: "endpoints", cron: "crons" } as const;
const LEGEND_KEY = { symbol: "changedSymbol", caller: "callers", endpoint: "endpoints", cron: "crons" } as const;

/** Modal body: 4-column node-link SVG with hover/focus path highlight. Labels are React text (escaped). */
export function BlastGraph({ downstream }: { downstream: BlastRadius["downstream"] }) {
  const t = useTranslations("blast");
  const layout = useMemo(() => layoutGraph(downstream), [downstream]);
  const [active, setActive] = useState<string | null>(null);
  const hl = useMemo(() => (active ? connected(layout, active) : null), [layout, active]);

  if (layout.nodes.length === 0) return <p style={s.empty}>{t("graph.empty")}</p>;

  const dim = (on: boolean) => (hl && !on ? DIM_OPACITY : 1);

  return (
    <div style={s.body}>
      <div style={s.scroll}>
        <div style={{ ...s.headers, width: layout.width }}>
          {COLUMNS.map((k) => (
            <span key={k} style={{ ...s.header, left: layout.colX[k], color: k === "caller" ? "var(--text-muted)" : COLOR[k] }}>
              {t(`graph.columns.${COUNT_KEY[k]}`, { count: layout.columns[COUNT_KEY[k]] })}
            </span>
          ))}
        </div>
        <svg width={layout.width} height={layout.height} style={s.svg} role="img" aria-label={t("graph.ariaLabel")}>
          {layout.edges.map((e) => {
            const on = !!hl?.edges.has(e.id);
            const x1 = e.from.x + e.from.w;
            const y1 = e.from.y + e.from.h / 2;
            const x2 = e.to.x;
            const y2 = e.to.y + e.to.h / 2;
            const mx = (x1 + x2) / 2;
            return (
              <path
                key={e.id}
                d={`M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`}
                fill="none"
                stroke={on ? "var(--accent)" : "var(--border-strong)"}
                strokeWidth={on ? 1.75 : 1.25}
                opacity={dim(on)}
              />
            );
          })}
          {layout.nodes.map((n) => {
            const on = !!hl?.nodes.has(n.id);
            return (
              <g
                key={n.id}
                transform={`translate(${n.x},${n.y})`}
                tabIndex={0}
                data-node={n.id}
                data-active={on ? "true" : undefined}
                data-dim={hl && !on ? "true" : undefined}
                opacity={dim(on)}
                style={{ outline: "none", cursor: "default" }}
                onMouseEnter={() => setActive(n.id)}
                onMouseLeave={() => setActive(null)}
                onFocus={() => setActive(n.id)}
                onBlur={() => setActive(null)}
              >
                <title>{n.title}</title>
                <rect width={n.w} height={n.h} rx={7} fill="var(--bg-elevated)" stroke={COLOR[n.kind]} strokeWidth={n.id === active ? 2 : 1.25} />
                <text
                  x={12}
                  y={n.sub ? 18 : n.h / 2 + 4}
                  fontSize={12}
                  fontFamily="JetBrains Mono, monospace"
                  fill="var(--text-primary)"
                >
                  {n.label}
                </text>
                {n.sub && (
                  <text x={12} y={34} fontSize={10.5} fontFamily="JetBrains Mono, monospace" fill="var(--text-muted)">
                    {n.sub}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
      <div style={s.legend}>
        {COLUMNS.map((k) => (
          <span key={k} style={s.legendItem}>
            <span style={{ ...s.swatch, borderColor: COLOR[k] }} />
            {t(`legend.${LEGEND_KEY[k]}`)}
          </span>
        ))}
      </div>
    </div>
  );
}
