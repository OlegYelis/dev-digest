/* DocPreviewDrawer — full effective text of one document (AC-18), with an attach toggle
   wired to the picker's save. Portaled: the kit Drawer is not (client/INSIGHTS.md). */
"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Badge, Checkbox, Drawer, ErrorState, Markdown, Skeleton } from "@devdigest/ui";
import { useContextDoc } from "@/lib/hooks/core";
import { DOC_TYPE_COLORS } from "../../constants";
import { splitPath } from "../../helpers";
import { s } from "./styles";

export function DocPreviewDrawer({
  repoId,
  path,
  attached,
  onToggle,
  onClose,
}: {
  repoId: string;
  path: string;
  attached: boolean;
  onToggle: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("context");
  const doc = useContextDoc(repoId, path);
  const type = doc.data?.type ?? "docs";
  const colors = DOC_TYPE_COLORS[type];
  const { name, dir } = splitPath(path);

  return createPortal(
    <Drawer
      width={640}
      title={<span className="mono">{name}</span>}
      subtitle={dir && <span className="mono">{dir}</span>}
      onClose={onClose}
    >
      {doc.isLoading ? (
        <Skeleton height={120} />
      ) : doc.isError || !doc.data ? (
        <ErrorState body={t("editor.loadError")} onRetry={() => doc.refetch()} />
      ) : (
        <>
          <div style={s.meta}>
            <Badge color={colors.color} bg={colors.bg}>
              {type}
            </Badge>
            <span style={s.muted}>{t("picker.tokens", { tokens: doc.data.tokens ?? 0 })}</span>
            <span style={s.muted}>{t("picker.usedBy", { n: doc.data.used_by ?? 0 })}</span>
            <div style={s.toggle}>
              <Checkbox checked={attached} onChange={onToggle} label={t("picker.attach")} />
            </div>
          </div>
          <div style={s.body}>
            <Markdown>{doc.data.content}</Markdown>
          </div>
        </>
      )}
    </Drawer>,
    document.body,
  );
}
