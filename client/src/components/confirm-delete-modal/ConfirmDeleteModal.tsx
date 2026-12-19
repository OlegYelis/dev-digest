/* ConfirmDeleteModal — small "Delete X?" confirmation on the kit Modal (replaces
   window.confirm). Clicks are stopped here so a modal opened from inside a
   clickable card doesn't also trigger the card's onClick (React events bubble through
   portals). Portaled to <body> so a dimmed card's `opacity` doesn't fade the modal. */
"use client";

import React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Button, Modal, type IconName } from "@devdigest/ui";
import { s } from "./styles";

export function ConfirmDeleteModal({
  title,
  body,
  pending,
  confirmLabel,
  confirmIcon = "Trash",
  onConfirm,
  onClose,
}: {
  title: string;
  body: React.ReactNode;
  pending?: boolean;
  /** Confirm button text; defaults to "Delete". */
  confirmLabel?: string;
  confirmIcon?: IconName;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("common");
  return createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <Modal
        width={440}
        title={title}
        onClose={onClose}
        footer={
          <div style={s.footer}>
            <Button kind="ghost" onClick={onClose} disabled={pending}>
              {t("actions.cancel")}
            </Button>
            <Button kind="danger" icon={confirmIcon} onClick={onConfirm} disabled={pending}>
              {pending ? t("states.deleting") : confirmLabel ?? t("actions.delete")}
            </Button>
          </div>
        }
      >
        <div style={s.body}>{body}</div>
      </Modal>
    </div>,
    document.body,
  );
}
