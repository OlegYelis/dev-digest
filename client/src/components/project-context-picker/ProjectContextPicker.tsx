/* ProjectContextPicker — attach / reorder the active repo's Markdown documents for one
   agent or skill. Every change saves the full ordered path list immediately (AC-15),
   like the agent Skills tab. Shared by both Context tabs. */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Checkbox, EmptyState, ErrorState, Icon, Skeleton } from "@devdigest/ui";
import { useActiveRepo } from "@/lib/repo-context";
import { useContextAttachments, useContextFiles, useSetContextAttachments } from "@/lib/hooks/core";
import { DocPreviewDrawer } from "./_components/DocPreviewDrawer";
import { DOC_TYPE_COLORS, TOKEN_WARN_THRESHOLD } from "./constants";
import { attachedTokens, buildRows, filterRows, move, shift, splitPath, toggle } from "./helpers";
import { s } from "./styles";

const srOnly: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
};

export function ProjectContextPicker({
  kind,
  ownerId,
  title,
  hint,
  footer,
}: {
  kind: "agent" | "skill";
  ownerId: string;
  title: string;
  hint: string;
  footer?: React.ReactNode;
}) {
  const t = useTranslations("context");
  const { repoId } = useActiveRepo();
  const files = useContextFiles(repoId);
  const attachments = useContextAttachments(kind, ownerId);
  const setAttachments = useSetContextAttachments(kind, ownerId);
  const [filter, setFilter] = React.useState("");
  const [preview, setPreview] = React.useState<string | null>(null);
  const dragFrom = React.useRef<string | null>(null);

  // EC-6: no active repo → empty state; saved attachments are left alone.
  if (!repoId) return <EmptyState icon="FileText" title={t("empty.title")} body={t("empty.body")} />;
  if (files.isLoading || attachments.isLoading) {
    return (
      <div style={s.skeletons}>
        <Skeleton height={40} />
        <Skeleton height={40} />
        <Skeleton height={40} />
      </div>
    );
  }
  if (files.isError || attachments.isError) {
    return (
      <ErrorState
        body={t("loadError")}
        onRetry={() => {
          files.refetch();
          attachments.refetch();
        }}
      />
    );
  }

  const paths = attachments.data?.paths ?? [];
  const rows = buildRows(files.data ?? [], paths);
  const attachedCount = rows.filter((r) => r.attached).length;
  const tokens = attachedTokens(rows);
  const overBudget = tokens > TOKEN_WARN_THRESHOLD;
  const save = (next: string[]) => {
    if (next.length !== paths.length || next.some((p, i) => p !== paths[i])) setAttachments.mutate(next);
  };

  return (
    <div style={s.wrap}>
      <div style={s.header}>
        <h2 style={s.h2}>{title}</h2>
        <Badge color="var(--accent)" bg="var(--accent-bg)">
          {t("picker.badge.ofTotal", {
            attached: attachedCount,
            total: rows.length,
          })}
        </Badge>
        <span style={overBudget ? s.tokensWarn : s.tokens} className="mono">
          {overBudget && <Icon.AlertTriangle size={13} aria-hidden />}
          {t("picker.tokens", { tokens })}
          {overBudget && <span>{t("picker.tokensWarn", { max: TOKEN_WARN_THRESHOLD })}</span>}
        </span>
        <div style={s.filter}>
          <Icon.Search size={13} style={s.filterIcon} />
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={t("picker.filterPlaceholder")}
            aria-label={t("picker.filterPlaceholder")}
            style={s.filterInput}
          />
        </div>
      </div>
      <p style={s.hint}>{hint}</p>
      <div style={s.list}>
        {filterRows(rows, filter).map((r) => {
          const { name, dir } = splitPath(r.path);
          const colors = DOC_TYPE_COLORS[r.type];
          const openPreview = () => setPreview(r.path);
          return (
            <div
              key={r.path}
              data-testid={`context-row-${r.path}`}
              style={s.row(r.attached)}
              draggable
              tabIndex={r.attached ? 0 : undefined}
              onDragStart={() => (dragFrom.current = r.path)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom.current) save(move(paths, dragFrom.current, r.path));
                dragFrom.current = null;
              }}
              onKeyDown={(e) => {
                if (!r.attached || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
                e.preventDefault();
                save(shift(paths, r.path, e.key === "ArrowUp" ? -1 : 1));
              }}
            >
              <span style={s.handle} aria-hidden>
                <Icon.Menu size={14} />
              </span>
              <Checkbox
                checked={r.attached}
                onChange={() => save(toggle(paths, r.path))}
                label={
                  <>
                    <span style={srOnly}>{r.path}</span>
                    <span aria-hidden>
                      <span className="mono" style={s.name}>
                        {name}
                      </span>
                      <span className="mono" style={s.dir}>
                        {dir}
                      </span>
                    </span>
                  </>
                }
              />
              <div style={s.right}>
                {r.notFound && <Badge color="var(--crit)">{t("picker.notFound")}</Badge>}
                <Badge color={colors.color} bg={colors.bg}>
                  {r.type}
                </Badge>
                <Button size="sm" icon="Eye" aria-label={t("picker.previewLabel", { path: r.path })} onClick={openPreview}>
                  {t("picker.preview")}
                </Button>
              </div>
            </div>
          );
        })}
      </div>
      {footer && (
        <div style={s.footer}>
          <span>{footer}</span>
        </div>
      )}
      {preview && (
        <DocPreviewDrawer
          repoId={repoId}
          path={preview}
          attached={paths.includes(preview)}
          onToggle={() => save(toggle(paths, preview))}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}
