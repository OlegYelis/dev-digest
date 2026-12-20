/* EvalCaseModal — create / edit one eval case (shared by the agent and skill Evals tabs and
   the finding card). Diff and JSON are rendered as plain text only. Portaled to <body> so a
   dimmed or transformed ancestor does not fade it. */
"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { Badge, Button, Icon, Modal, Tabs, TextInput, Toggle } from "@devdigest/ui";
import type { EvalCaseInput, EvalCaseListItem, EvalOwnerKind } from "@devdigest/shared";
import { useCreateEvalCase, useStartEvalRun, useUpdateEvalCase } from "@/lib/hooks";
import { formatCost } from "@/components/run-cost-badge";
import { DiffEditor } from "./DiffEditor";
import { INPUT_TABS, type InputTab } from "./constants";
import { appendSkeleton, filesFromDiff, formFromInput, parseExpected, toInput } from "./helpers";
import { s } from "./styles";

export interface EvalCaseModalProps {
  ownerKind: EvalOwnerKind;
  ownerId: string;
  ownerName: string;
  /** Set when editing an existing case (Save → PUT). */
  caseId?: string;
  initial?: EvalCaseInput;
  lastResult?: EvalCaseListItem["last_result"];
  /** Server / draft error (e.g. diff unavailable): shown as a banner, Save and Run are disabled. */
  error?: string;
  onClose: () => void;
}

export function EvalCaseModal({ ownerKind, ownerId, ownerName, caseId, initial, lastResult, error, onClose }: EvalCaseModalProps) {
  const t = useTranslations("eval");
  const [form, setForm] = useState(() => formFromInput(initial, ownerKind, ownerId));
  const [tab, setTab] = useState<InputTab>("diff");
  const [runOnSave, setRunOnSave] = useState(false);
  const [busy, setBusy] = useState(false);
  const create = useCreateEvalCase();
  const update = useUpdateEvalCase();
  const start = useStartEvalRun(ownerKind, ownerId);

  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const parsed = useMemo(() => parseExpected(form.expectedText), [form.expectedText]);
  const files = useMemo(() => filesFromDiff(form.diff), [form.diff]);
  const nameOk = form.name.trim() !== "";
  const canSave = nameOk && parsed.ok && !error && !busy;

  // Save first, then (optionally) start a single-case run. Failures are toasted globally.
  const submit = async (run: boolean) => {
    if (!parsed.ok) return;
    setBusy(true);
    try {
      const input = toInput(form, parsed.items);
      const saved = caseId ? await update.mutateAsync({ id: caseId, input }) : await create.mutateAsync(input);
      if (run) await start.mutateAsync({ case_id: saved.id });
      onClose();
    } catch {
      /* already toasted by the global MutationCache.onError */
    } finally {
      setBusy(false);
    }
  };

  const tabs = INPUT_TABS.map((k) => ({ key: k, label: t(`caseEditor.tabs.${k}`) }));
  const title = t("caseEditor.caseTitle", { name: form.name.trim() || t("caseEditor.newCase") });

  return createPortal(
    <div onClick={(e) => e.stopPropagation()}>
      <Modal
        width={1000}
        title={title}
        subtitle={t("caseEditor.subtitle", { owner: ownerName })}
        onClose={onClose}
        footer={
          <div style={s.footer}>
            <label style={s.runOnSave}>
              <Toggle on={runOnSave} onChange={setRunOnSave} />
              {t("caseEditor.runOnSave")}
            </label>
            <Button kind="ghost" onClick={onClose}>
              {t("caseEditor.cancel")}
            </Button>
            <Button kind="secondary" icon="Play" disabled={!canSave} onClick={() => submit(true)}>
              {busy ? t("caseEditor.running") : t("caseEditor.runCase")}
            </Button>
            <Button kind="primary" icon="Check" disabled={!canSave} onClick={() => submit(runOnSave)}>
              {busy ? t("caseEditor.saving") : t("caseEditor.save")}
            </Button>
          </div>
        }
      >
        <div style={s.body}>
          <div style={s.col}>
            {error && (
              <div role="alert" style={s.error}>
                {error}
              </div>
            )}
            <div>
              <div style={s.label}>{t("caseEditor.nameLabel")} *</div>
              <TextInput
                aria-label={t("caseEditor.nameLabel")}
                value={form.name}
                onChange={(name) => set({ name })}
                placeholder={t("caseEditor.namePlaceholder")}
                mono
              />
            </div>
            <div>
              <div style={s.label}>{t("caseEditor.inputLabel")}</div>
              <Tabs tabs={tabs} value={tab} onChange={(k) => setTab(k as InputTab)} pad="0" />
            </div>
            {tab === "diff" && (
              <DiffEditor
                label={t("caseEditor.tabs.diff")}
                value={form.diff}
                placeholder={t("caseEditor.diffPlaceholder")}
                onChange={(diff) => set({ diff })}
              />
            )}
            {tab === "files" &&
              (files.length === 0 ? (
                <div style={s.muted}>{t("caseEditor.filesEmpty")}</div>
              ) : (
                <ul style={s.files}>
                  {files.map((f) => (
                    <li key={f.path} style={s.fileRow}>
                      <span className="mono">{f.path}</span>
                      <span className="mono" style={s.muted}>
                        {f.ranges.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              ))}
            {tab === "prMeta" && (
              <>
                <div>
                  <div style={s.label}>{t("caseEditor.titleLabel")}</div>
                  <TextInput
                    aria-label={t("caseEditor.titleLabel")}
                    value={form.prTitle}
                    onChange={(prTitle) => set({ prTitle })}
                    placeholder={t("caseEditor.titlePlaceholder")}
                  />
                </div>
                <div>
                  <div style={s.label}>{t("caseEditor.bodyLabel")}</div>
                  <textarea
                    aria-label={t("caseEditor.bodyLabel")}
                    style={s.field}
                    rows={8}
                    value={form.prBody}
                    placeholder={t("caseEditor.bodyPlaceholder")}
                    onChange={(e) => set({ prBody: e.target.value })}
                  />
                </div>
              </>
            )}
          </div>
          <div style={s.col}>
            <div style={s.expectedHead}>
              <div style={s.label}>{t("caseEditor.expectedOutput")}</div>
              {parsed.ok ? (
                <Badge icon="Check" color="var(--ok)" bg="var(--ok-bg)">{t("caseEditor.validJson")}</Badge>
              ) : (
                <Badge icon="X" color="var(--crit)" bg="var(--crit-bg)">{t("caseEditor.invalidJson")}</Badge>
              )}
              <Button kind="secondary" size="sm" icon="Plus" style={s.skeletonBtn} onClick={() => set({ expectedText: appendSkeleton(form.expectedText) })}>
                {t("caseEditor.findingSkeleton")}
              </Button>
            </div>
            <textarea
              aria-label={t("caseEditor.expectedOutput")}
              style={s.mono}
              rows={16}
              spellCheck={false}
              value={form.expectedText}
              onChange={(e) => set({ expectedText: e.target.value })}
            />
            {!parsed.ok && (
              <div role="status" style={s.problem}>
                {parsed.message}
              </div>
            )}
            {lastResult && (
              <div style={s.lastRun(lastResult.pass)}>
                {lastResult.pass ? <Icon.CheckCircle size={18} style={{ color: "var(--ok)" }} /> : <Icon.XCircle size={18} style={{ color: "var(--crit)" }} />}
                <span>
                  <strong>{lastResult.pass ? t("caseEditor.lastRunPassed") : t("caseEditor.lastRunFailed")}</strong>
                  <span style={s.muted}>
                    {" · "}
                    {t("evalsTab.expectedFindings", { expected: lastResult.expected_count, got: lastResult.got_count })}
                    {lastResult.duration_ms != null ? ` · ${(lastResult.duration_ms / 1000).toFixed(1)}s` : ""}
                    {lastResult.cost_usd != null ? ` · ${formatCost(lastResult.cost_usd)}` : ""}
                  </span>
                </span>
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>,
    document.body,
  );
}
