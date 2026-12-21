/* EvalCasesPanel — the "Eval cases" section shared by the agent and skill Evals tabs:
   N / M passing badge, Run all evals, New eval case, and one row per case. */
"use client";

import React, { useState } from "react";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon } from "@devdigest/ui";
import type { EvalCaseListItem, EvalOwnerKind } from "@devdigest/shared";
import { ConfirmDeleteModal } from "@/components/confirm-delete-modal";
import { EvalCaseModal } from "@/components/eval-case-modal";
import { useDeleteEvalCase, useEvalCases, useStartEvalRun } from "@/lib/hooks";
import { expectationChip, passingCount, passingTint, toCaseInput } from "./helpers";
import { s } from "./styles";

export interface EvalCasesPanelProps {
  ownerKind: EvalOwnerKind;
  ownerId: string;
  ownerName: string;
  /** When set, both Run buttons are disabled and show it as a tooltip (e.g. skill without host). */
  runDisabledReason?: string;
}

// shortcut: a fixed polling window after starting a run, not tied to run status; upgrade if runs outlast it.
const POLL_WINDOW_MS = 90_000;

type Editing = { kind: "new" } | { kind: "edit"; item: EvalCaseListItem };

export function EvalCasesPanel({ ownerKind, ownerId, ownerName, runDisabledReason }: EvalCasesPanelProps) {
  const t = useTranslations("eval");
  const [pollUntil, setPollUntil] = useState(0);
  const { data: cases = [], isLoading } = useEvalCases(ownerKind, ownerId, Date.now() < pollUntil);
  const start = useStartEvalRun(ownerKind, ownerId);
  const del = useDeleteEvalCase();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<EvalCaseListItem | null>(null);

  const noRun = cases.length === 0 || !!runDisabledReason;
  const run = (caseId?: string) =>
    start.mutate(caseId ? { case_id: caseId } : {}, { onSuccess: () => setPollUntil(Date.now() + POLL_WINDOW_MS) });

  return (
    <section>
      <div style={s.head}>
        <div style={s.title}>
          {t("evalsTab.casesHeading")}
          <Badge {...passingTint(passingCount(cases), cases.length)}>{t("evalsTab.passingBadge", { passed: passingCount(cases), total: cases.length })}</Badge>
        </div>
        <Button kind="secondary" icon="Play" disabled={noRun || start.isPending} title={runDisabledReason} onClick={() => run()}>
          {t("evalsTab.runAllEvals")}
        </Button>
        <Button kind="primary" icon="Plus" onClick={() => setEditing({ kind: "new" })}>
          {t("caseEditor.newCase")}
        </Button>
      </div>

      {isLoading ? (
        <div style={s.muted}>{t("evalsTab.loadingCases")}</div>
      ) : cases.length === 0 ? (
        <div style={s.muted}>{t("evalsTab.emptyCases")}</div>
      ) : (
        <ul style={{ ...s.list, listStyle: "none", margin: 0, padding: 0 }}>
          {cases.map((c) => {
            const chip = expectationChip(c.expected_output);
            return (
              <li key={c.id} style={s.row}>
                {c.status === "passed" ? (
                  <Icon.CheckCircle size={16} style={{ color: "var(--ok, #2da44e)" }} />
                ) : c.status === "failed" ? (
                  <Icon.XCircle size={16} style={{ color: "var(--crit)" }} />
                ) : (
                  <span style={s.dot} />
                )}
                <div style={s.text}>
                  <span className="mono" style={s.name}>
                    {c.name}
                  </span>
                  <span style={s.sub}>
                    {c.got_count == null
                      ? t("evalsTab.neverRun")
                      : t("evalsTab.expectedFindings", { expected: c.expected_count, got: c.got_count })}
                  </span>
                </div>
                <Badge>{chip ?? t("evalsTab.emptyChipFull")}</Badge>
                <div style={s.actions}>
                  <Button kind="tertiary" size="sm" icon="Play" aria-label={t("evalsTab.run")} title={runDisabledReason ?? t("evalsTab.run")} disabled={!!runDisabledReason || start.isPending} onClick={() => run(c.id)} />
                  <Button kind="tertiary" size="sm" icon="Edit" aria-label={t("evalsTab.edit")} title={t("evalsTab.edit")} onClick={() => setEditing({ kind: "edit", item: c })} />
                  <Button kind="tertiary" size="sm" icon="Trash" aria-label={t("evalsTab.delete")} title={t("evalsTab.delete")} onClick={() => setDeleting(c)} />
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <EvalCaseModal
          ownerKind={ownerKind}
          ownerId={ownerId}
          ownerName={ownerName}
          caseId={editing.kind === "edit" ? editing.item.id : undefined}
          initial={editing.kind === "edit" ? toCaseInput(editing.item) : undefined}
          lastResult={editing.kind === "edit" ? editing.item.last_result : undefined}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <ConfirmDeleteModal
          title={t("evalsTab.confirmDeleteTitle")}
          body={t("evalsTab.confirmDeleteBody", { name: deleting.name })}
          confirmLabel={t("evalsTab.confirmDeleteConfirm")}
          pending={del.isPending}
          onConfirm={() => del.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
          onClose={() => setDeleting(null)}
        />
      )}
    </section>
  );
}
