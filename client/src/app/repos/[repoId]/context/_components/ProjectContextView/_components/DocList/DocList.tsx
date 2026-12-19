/* DocList — left pane: heading + rescan, one row per document, footer totals (AC-10). */
"use client";

import React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, Button, Icon } from "@devdigest/ui";
import type { SpecFile } from "@devdigest/shared";
import { splitPath } from "@/components/project-context-picker";
import { capReached, topFolder, totalTokens } from "../../helpers";
import { s } from "./styles";

const STUBS = [
  ["Plus", "newDoc"],
  ["Folder", "newFolder"],
  ["Upload", "upload"],
] as const;

export function DocList({
  docs,
  selected,
  onSelect,
  updatedAt,
  rescanning,
  onRescan,
}: {
  docs: SpecFile[];
  selected: string | null;
  onSelect: (path: string) => void;
  /** Epoch ms of the last list refresh (React Query `dataUpdatedAt`). */
  updatedAt: number;
  rescanning: boolean;
  onRescan: () => void;
}) {
  const t = useTranslations("context");
  const format = useFormatter();
  return (
    <div style={s.pane}>
      <div style={s.header}>
        <span style={s.title}>{t("title")}</span>
        <div style={s.toolbar}>
          {/* Design toolbar; new file / folder / upload are out of scope (spec D-1), so they are disabled stubs. */}
          {STUBS.map(([icon, key]) => (
            <Button key={key} kind="ghost" size="sm" icon={icon} disabled aria-label={t(`toolbar.${key}`)} title={t("toolbar.unavailable", { action: t(`toolbar.${key}`) })} />
          ))}
          <Button kind="ghost" size="sm" icon="RefreshCw" loading={rescanning} onClick={onRescan} aria-label={t("rescan")} title={t("rescan")} />
        </div>
      </div>
      <div style={s.list}>
        {docs.map((d) => {
          const { name, dir } = splitPath(d.path);
          const folder = topFolder(d.path);
          return (
            <button key={d.path} type="button" style={s.row(d.path === selected)} aria-current={d.path === selected} aria-label={d.edited ? `${d.path}, ${t("edited")}` : d.path} onClick={() => onSelect(d.path)}>
              <Icon.FileText size={14} />
              <span style={s.text} title={d.path}>
                <span className="mono" style={s.name}>{name}</span>
                <span className="mono" style={s.dir}>{dir}</span>
              </span>
              {d.edited && <span style={s.edited}>{t("edited")}</span>}
              <Badge mono style={s.tag} {...(folder === "docs" ? { color: "var(--ok)", bg: "var(--ok-bg)" } : {})}>
                {folder}
              </Badge>
            </button>
          );
        })}
      </div>
      <div style={s.footer}>
        <span>
          {t("footer", {
            n: docs.length,
            tokens: totalTokens(docs),
            ago: format.relativeTime(new Date(updatedAt), new Date()),
          })}
        </span>
        {capReached(docs.length) && <span>{t("capNote", { max: docs.length })}</span>}
      </div>
    </div>
  );
}
