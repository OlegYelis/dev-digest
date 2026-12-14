/* EditDiffBlock — committed → edited line diff plus Discard edit (AC-47/48/49). */
"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@devdigest/ui";
import { LineDiff } from "@/components/line-diff";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { s } from "./styles";

export function EditDiffBlock({
  committed,
  content,
  baseChanged,
  discarding,
  onDiscard,
}: {
  committed: string;
  content: string;
  baseChanged: boolean;
  discarding: boolean;
  onDiscard: () => void;
}) {
  const t = useTranslations("context");
  const [confirming, setConfirming] = React.useState(false);
  return (
    <div style={s.block}>
      <div style={s.header}>
        <span style={s.note}>{baseChanged ? t("diff.baseChanged") : ""}</span>
        <Button size="sm" kind="secondary" onClick={() => setConfirming(true)}>
          {t("diff.discard")}
        </Button>
      </div>
      <LineDiff oldText={committed} newText={content} identicalLabel={t("diff.identical")} />
      {confirming && (
        <ConfirmDeleteModal
          title={t("discard.title")}
          body={t("discard.body")}
          confirmLabel={t("discard.confirm")}
          confirmIcon="X"
          pending={discarding}
          onConfirm={onDiscard}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}
