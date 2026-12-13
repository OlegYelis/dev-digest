"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Icon, Skeleton } from "@devdigest/ui";
import { usePrHistory } from "@/lib/hooks";
import type { ApiError } from "@/lib/api";
import { HistoryRow } from "./_components/HistoryRow";
import { s } from "./styles";

interface HistoryAccordionProps {
  prId: string | null | undefined;
}

/** "Prior PRs touching these files": collapsed-by-default accordion; header is the only control. */
export function HistoryAccordion({ prId }: HistoryAccordionProps) {
  const t = useTranslations("brief");
  const { data, isLoading, error } = usePrHistory(prId);
  const [open, setOpen] = useState(false);

  let body: React.ReactNode;
  if (isLoading) body = <div style={s.text}><Skeleton height={48} /></div>;
  else if (error) body = <p style={s.text}>{(error as ApiError).code === "github_not_configured" ? t("history.noToken") : t("history.error")}</p>;
  else if (!data || data.history.length === 0) body = <p style={s.text}>{t("noHistory")}</p>;
  else body = data.history.map((h, i) => <HistoryRow key={h.pr_number} item={h} last={i === data.history.length - 1} />);

  return (
    <div style={s.root}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        style={{ ...s.header, background: open ? "var(--bg-surface)" : "transparent" }}
      >
        <Icon.History size={14} style={s.icon} />
        <span style={s.title}>{t("history.title")}</span>
        {data && <Badge color="var(--text-secondary)">{data.history.length}</Badge>}
        <Icon.ChevronDown size={15} style={{ ...s.chevron, transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && <div style={s.body}>{body}</div>}
    </div>
  );
}
