/* EvalCaseFromFinding — opens the eval case modal for one finding: prefilled from the draft
   endpoint, or in edit mode when a case for the finding already exists. Nothing is saved here. */
"use client";

import React from "react";
import { EvalCaseModal } from "@/components/eval-case-modal";
import { useEvalCase, useEvalCaseDraft } from "@/lib/hooks";

export function EvalCaseFromFinding({
  findingId,
  agentName,
  onClose,
}: {
  findingId: string;
  agentName: string;
  onClose: () => void;
}) {
  const draft = useEvalCaseDraft(findingId, true);
  const existingId = draft.data?.existing_case_id ?? null;
  const existing = useEvalCase(existingId);

  if (draft.isError) {
    // Owner is unknown without a draft; Save is disabled while `error` is set.
    return <EvalCaseModal ownerKind="agent" ownerId="" ownerName={agentName} error={draft.error.message} onClose={onClose} />;
  }
  if (!draft.data || (existingId && !existing.data)) return null;

  const input = draft.data.input;
  return existing.data ? (
    <EvalCaseModal
      ownerKind={existing.data.owner_kind}
      ownerId={existing.data.owner_id}
      ownerName={agentName}
      caseId={existing.data.id}
      initial={existing.data}
      lastResult={existing.data.last_result}
      onClose={onClose}
    />
  ) : (
    <EvalCaseModal ownerKind={input.owner_kind} ownerId={input.owner_id} ownerName={agentName} initial={input} onClose={onClose} />
  );
}
