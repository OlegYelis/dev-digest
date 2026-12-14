import React from "react";
import { Avatar, Markdown } from "@devdigest/ui";
import type { PrHistoryItem } from "@/lib/types";
import { s } from "./styles";

interface HistoryRowProps {
  item: PrHistoryItem;
  last: boolean;
}

export function HistoryRow({ item, last }: HistoryRowProps) {
  return (
    <div style={{ ...s.row, borderBottom: last ? "none" : "1px solid var(--border)" }}>
      <div style={s.rail}>
        <span style={s.dot} />
        {!last && <span style={s.line} />}
      </div>
      <div style={s.body}>
        <div style={s.titleRow}>
          <span className="mono" style={s.num}>#{item.pr_number}</span>
          <span style={s.title}>{item.title}</span>
        </div>
        <div style={s.meta}>
          <Avatar name={item.author} size={15} />
          {item.author}·{item.merged_at.slice(0, 10)}
        </div>
        {item.notes && (
          <div style={s.notes}>
            <Markdown>{item.notes}</Markdown>
          </div>
        )}
      </div>
    </div>
  );
}
