"use client";

import React from "react";
import { useTranslations } from "next-intl";
import { SectionLabel, Button } from "@devdigest/ui";
import {
  DiffViewer,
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
import type { FindingRecord, PrFile } from "@devdigest/shared";
import { FindingCard } from "../FindingCard";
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
}: DiffTabProps) {
  const t = useTranslations("prReview");
  const ts = useTranslations("shell");
  const { data: comments } = usePrComments(prId);
  const { data: smart } = useSmartDiff(prId);
  const create = useCreatePrComment(prId);
  const action = useFindingAction();
  // GitHub order by default; findings are overlaid only in smart order.
  const [order, setOrder] = React.useState<DiffOrder>("original");
  // Cards visible by default (P1); hiding keeps bars, labels, dots and counts.
  const [showFindings, setShowFindings] = React.useState(true);
  // GitHub comments have their own toggle, in both orders.
  const [showComments, setShowComments] = React.useState(true);
  const smartOrder = order === "smart";

  const flagged = React.useMemo(() => flaggedPaths(findings), [findings]);
  const commentCount = comments?.length ?? 0;
  // Dismissed findings still render (muted), so they must stay reachable via the toggle.
  const hasFindingsToggle = smartOrder && findings.length > 0;

  const commenting: DiffCommentApi = {
    comments: comments ?? [],
    canComment: !!canComment && !!prId,
    showComments,
    posting: create.isPending,
    onSubmit: async (input) => {
      try {
        const res = await create.mutateAsync(input);
        setShowComments(true); // a just-posted comment shouldn't stay hidden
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
    showCards: showFindings,
    renderFinding: (f, onClose) => (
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
      />
    ),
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
            {commentCount > 0 && (
              <Button
                kind="ghost"
                size="sm"
                icon={showComments ? "EyeOff" : "Eye"}
                onClick={() => setShowComments((v) => !v)}
              >
                {t(
                  showComments
                    ? "smartDiff.hideComments"
                    : "smartDiff.showComments",
                  { count: commentCount },
                )}
              </Button>
            )}
            {hasFindingsToggle && (
              <Button
                kind="ghost"
                size="sm"
                icon={showFindings ? "EyeOff" : "Eye"}
                onClick={() => setShowFindings((v) => !v)}
              >
                {t(
                  showFindings
                    ? "smartDiff.hideFindings"
                    : "smartDiff.showFindings",
                  { count: findings.length },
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

      {groups ? (
        <div style={s.groups}>
          {groups.map((g) => (
            <FileGroup
              key={g.role}
              role={g.role}
              fileCount={g.files.length}
              flagged={hasReviews ? countFlagged(g.files, flagged) : NOT_FLAGGED}
            >
              {(filesOpen) => (
                // Remount on change so every card takes the forced open state.
                <DiffViewer
                  key={String(filesOpen)}
                  files={g.files}
                  commenting={commenting}
                  findingApi={findingApi}
                  defaultOpen={filesOpen ?? undefined}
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
        />
      )}
    </section>
  );
}
