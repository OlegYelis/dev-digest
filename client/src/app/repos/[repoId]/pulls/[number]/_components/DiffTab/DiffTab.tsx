"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel, Button } from "@devdigest/ui";
import {
  DiffViewer,
  type DiffTarget,
  type DiffCommentApi,
  type DiffFindingApi,
} from "@/components/diff-viewer";
import {
  usePrComments,
  useCreatePrComment,
  useSmartDiff,
  useFindingAction,
} from "@/lib/hooks/reviews";
import { notify } from "@/lib/toast";
import type { FindingRecord, PrFile, ReviewRecord } from "@devdigest/shared";
import { FindingCard } from "../FindingCard";
import { EvalCaseFromFinding } from "../EvalCaseFromFinding";
import { FileGroup } from "./_components/FileGroup";
import { OrderToggle, type DiffOrder } from "./_components/OrderToggle";
import { countFlagged, flaggedPaths, joinGroups } from "./helpers";
import { s } from "./styles";

const NOT_FLAGGED = { count: 0, severity: null };

interface DiffTabProps {
  prId: string | null;
  filesCount: number;
  files: PrFile[];
  /** Inline commenting is offered only on open PRs (GitHub rejects otherwise). */
  canComment?: boolean;
  /** Latest-per-agent findings, dismissed included (shown muted; not counted). */
  findings: FindingRecord[];
  hasReviews: boolean;
  additions: number;
  deletions: number;
  repoFullName?: string | null;
  headSha?: string | null;
  /** Deep-link target (from the PR Brief): open, outline and scroll to it. */
  target?: DiffTarget;
  /** Reviews the findings come from: their agents gate "Turn into eval case". */
  reviews?: ReviewRecord[];
}

export function DiffTab({
  prId,
  filesCount,
  files,
  canComment,
  findings,
  hasReviews,
  additions,
  deletions,
  repoFullName,
  headSha,
  target: requested,
  reviews,
}: DiffTabProps) {
  const t = useTranslations("prReview");
  const ts = useTranslations("shell");
  const tb = useTranslations("brief");
  const { data: comments } = usePrComments(prId);
  const { data: smart } = useSmartDiff(prId);
  const create = useCreatePrComment(prId);
  const action = useFindingAction();
  // GitHub order by default; findings are overlaid only in smart order, so a brief deep link opens in smart.
  const [order, setOrder] = React.useState<DiffOrder>(requested ? "smart" : "original");
  // One toggle for GitHub comments and finding cards (visible by default, P1);
  // hiding keeps bars, labels, dots and counts.
  const [showNotes, setShowNotes] = React.useState(true);
  // Only a path that is one of the PR's files becomes the target (URL input is untrusted).
  const target = requested && files.some((f) => f.path === requested.path) ? requested : undefined;
  const smartOrder = order === "smart";
  const [evalFindingId, setEvalFindingId] = React.useState<string | null>(null);

  const flagged = React.useMemo(() => flaggedPaths(findings), [findings]);
  const commentCount = comments?.length ?? 0;
  // Dismissed findings still render (muted), so they must stay reachable via the toggle.
  const findingCount = smartOrder ? findings.length : 0;
  const noteCount = commentCount + findingCount;

  const commenting: DiffCommentApi = {
    comments: comments ?? [],
    canComment: !!canComment && !!prId,
    showComments: showNotes,
    posting: create.isPending,
    onSubmit: async (input) => {
      try {
        const res = await create.mutateAsync(input);
        setShowNotes(true); // a just-posted comment shouldn't stay hidden
        return res;
      } catch (err) {
        notify.error(
          err instanceof Error ? err.message : ts("diffViewer.postError"),
        );
        throw err;
      }
    },
  };

  const findingApi: DiffFindingApi = {
    findings,
    showCards: showNotes,
    renderFinding: (f, onClose) => {
      const rv = reviews?.find((r) => r.id === f.review_id);
      return (
      <FindingCard
        f={f}
        defaultExpanded
        onClose={onClose}
        onAction={(a) =>
          prId && action.mutate({ findingId: f.id, action: a, prId })
        }
        pending={action.isPending}
        repoFullName={repoFullName}
        headSha={headSha}
        evalSource={rv?.agent_id && rv.agent_name ? "available" : "unavailable"}
        onTurnIntoEval={() => setEvalFindingId(f.id)}
      />
      );
    },
  };

  // Smart order needs the grouping; while it loads/fails fall back to the flat list.
  const joined = smartOrder && smart ? joinGroups(smart, files) : [];
  const groups = joined.length > 0 ? joined : null;

  return (
    <section>
      <SectionLabel
        icon="Code"
        right={
          <span style={s.toggles}>
            {noteCount > 0 && (
              <Button
                kind="ghost"
                size="sm"
                icon={showNotes ? "EyeOff" : "Eye"}
                onClick={() => setShowNotes((v) => !v)}
              >
                {/* Original order overlays no findings, so the label names comments only. */}
                {t(
                  findingCount > 0
                    ? showNotes ? "smartDiff.hideNotes" : "smartDiff.showNotes"
                    : showNotes ? "smartDiff.hideComments" : "smartDiff.showComments",
                  { count: noteCount },
                )}
              </Button>
            )}
          </span>
        }
      >
        {t("smartDiff.title")}
      </SectionLabel>

      <div style={s.summaryRow}>
        <span style={s.summaryText}>
          <span>
            {t("smartDiff.summary", { files: filesCount })}
            <span className="mono tnum" style={s.addText}>
              +{additions}
            </span>{" "}
            <span className="mono tnum" style={s.delText}>
              −{deletions}
            </span>
          </span>
          {!smartOrder ? null : !hasReviews ? (
            <span style={s.muted}>{t("smartDiff.reviewNotRun")}</span>
          ) : (
            flagged.size > 0 && (
              <span style={s.muted}>
                {t("smartDiff.flaggedFiles", { count: flagged.size })}
              </span>
            )
          )}
        </span>
        <OrderToggle value={order} onChange={setOrder} />
      </div>

      {requested && !target && <p style={s.notInDiff}>{tb("notInDiff", { path: requested.path })}</p>}

      {groups ? (
        <div style={s.groups}>
          {groups.map((g) => (
            <FileGroup
              key={g.role}
              role={g.role}
              fileCount={g.files.length}
              flagged={hasReviews ? countFlagged(g.files, flagged) : NOT_FLAGGED}
              forceOpen={!!target && g.files.some((f) => f.path === target.path)}
            >
              {(filesOpen) => (
                // Remount on change so every card takes the forced open state.
                <DiffViewer
                  key={String(filesOpen)}
                  files={g.files}
                  commenting={commenting}
                  findingApi={findingApi}
                  defaultOpen={filesOpen ?? undefined}
                  target={target}
                />
              )}
            </FileGroup>
          ))}
        </div>
      ) : (
        <DiffViewer
          files={files}
          commenting={commenting}
          findingApi={smartOrder ? findingApi : undefined}
          target={target}
        />
      )}
      {evalFindingId && (
        <EvalCaseFromFinding
          findingId={evalFindingId}
          agentName={reviews?.find((r) => r.findings.some((f) => f.id === evalFindingId))?.agent_name ?? ""}
          onClose={() => setEvalFindingId(null)}
        />
      )}
    </section>
  );
}
