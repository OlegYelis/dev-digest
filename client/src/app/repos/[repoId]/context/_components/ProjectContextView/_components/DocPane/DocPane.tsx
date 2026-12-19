/* DocPane — right pane for one document: Preview / Edit toggle, content, local-edit diff.
   Keyed by path in the parent, so an unsaved draft is dropped on selection change; leaving
   Edit also drops it (EC-25). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button, ErrorState, Markdown, Skeleton, Textarea } from "@devdigest/ui";
import { useContextDoc, useDiscardContextEdit, useSaveContextEdit } from "@/lib/hooks/core";
import { EditDiffBlock } from "../EditDiffBlock";
import { s } from "./styles";

export function DocPane({ repoId, path }: { repoId: string; path: string }) {
  const t = useTranslations("context");
  const doc = useContextDoc(repoId, path);
  const save = useSaveContextEdit(repoId);
  const discard = useDiscardContextEdit(repoId);
  // null = Preview; a string = Edit with that draft.
  const [draft, setDraft] = React.useState<string | null>(null);

  if (doc.isLoading) return <div style={s.body}><Skeleton height={160} /></div>;
  if (doc.isError || !doc.data) {
    return <ErrorState body={t("editor.loadError")} onRetry={() => doc.refetch()} />;
  }
  const d = doc.data;
  const content = d.content ?? "";
  const editing = draft !== null;

  return (
    <div style={s.pane}>
      <div style={s.header}>
        <span className="mono" style={s.name}>{path}</span>
        <div role="group" style={s.toggle}>
          <button type="button" aria-pressed={!editing} style={s.toggleBtn(!editing)} onClick={() => setDraft(null)}>
            {t("mode.preview")}
          </button>
          <button type="button" aria-pressed={editing} style={s.toggleBtn(editing)} onClick={() => setDraft(content)}>
            {t("mode.edit")}
          </button>
        </div>
        <span style={s.usedBy}>{t("picker.usedBy", { n: d.used_by ?? 0 })}</span>
      </div>
      <div style={s.body}>
        {editing ? (
          <div style={s.editor}>
            <div style={{ width: "100%" }}>
              <Textarea mono rows={20} value={draft} onChange={setDraft} />
            </div>
            <Button
              kind="primary"
              loading={save.isPending}
              disabled={save.isPending}
              onClick={() => save.mutate({ path, content: draft })}
            >
              {save.isPending ? t("editor.saving") : t("editor.save")}
            </Button>
          </div>
        ) : (
          <Markdown>{content}</Markdown>
        )}
      </div>
      {d.edited && (
        <EditDiffBlock
          committed={d.committed_content ?? ""}
          content={content}
          baseChanged={!!d.base_changed}
          discarding={discard.isPending}
          onDiscard={() => discard.mutate(path)}
        />
      )}
    </div>
  );
}
