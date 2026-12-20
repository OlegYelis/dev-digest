/* hooks/eval.ts — React Query hooks for eval cases, runs and dashboards. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { queryKeys } from "./keys";
import { useSkills } from "./skills";
import type {
  Agent,
  EvalCase,
  EvalCaseDraft,
  EvalCaseInput,
  EvalCaseListItem,
  EvalConfigSnapshotView,
  EvalDashboard,
  EvalOwnerKind,
  EvalRunAllResult,
  EvalRunDetail,
  EvalRunStarted,
  EvalRunStartInput,
  EvalRunSummary,
  EvalWorkspaceDashboard,
} from "@devdigest/shared";

const POLL_MS = 2000;
const isActive = (r: Pick<EvalRunSummary, "status">) => r.status === "queued" || r.status === "running";

/** `poll` = a run is queued/running (derive it from the dashboard's recent_runs). */
export function useEvalCases(ownerKind: EvalOwnerKind | null | undefined, ownerId: string | null | undefined, poll = false) {
  return useQuery({
    queryKey: queryKeys.evalCases(ownerKind, ownerId),
    queryFn: () =>
      api.get<EvalCaseListItem[]>(`/eval-cases?owner_kind=${ownerKind}&owner_id=${encodeURIComponent(ownerId ?? "")}`),
    enabled: !!ownerKind && !!ownerId,
    refetchInterval: poll ? POLL_MS : false,
  });
}

export function useEvalCase(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalCase(id),
    queryFn: () => api.get<EvalCaseListItem>(`/eval-cases/${id}`),
    enabled: !!id,
  });
}

/** Prefill only: nothing is persisted server-side. */
export function useEvalCaseDraft(findingId: string | null | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.evalCaseDraft(findingId),
    queryFn: () => api.get<EvalCaseDraft>(`/findings/${findingId}/eval-case-draft`),
    enabled: enabled && !!findingId,
    retry: false,
    gcTime: 0,
  });
}

function useInvalidateEval() {
  const qc = useQueryClient();
  return (extra: readonly (readonly unknown[])[] = []) => {
    qc.invalidateQueries({ queryKey: queryKeys.evalCasesAll() });
    qc.invalidateQueries({ queryKey: queryKeys.evalDashboardAll() });
    qc.invalidateQueries({ queryKey: queryKeys.evalWorkspace() });
    for (const queryKey of extra) qc.invalidateQueries({ queryKey });
  };
}

export function useCreateEvalCase() {
  const invalidate = useInvalidateEval();
  return useMutation({
    mutationFn: (input: EvalCaseInput) => api.post<EvalCase>("/eval-cases", input),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateEvalCase() {
  const invalidate = useInvalidateEval();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: EvalCaseInput }) => api.put<EvalCase>(`/eval-cases/${id}`, input),
    onSuccess: (_d, v) => invalidate([queryKeys.evalCase(v.id)]),
  });
}

export function useDeleteEvalCase() {
  const invalidate = useInvalidateEval();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/eval-cases/${id}`),
    // Invalidate only: removing the query would refetch a 404 while the editor is mounted.
    onSuccess: () => invalidate(),
  });
}

export function useStartEvalRun(ownerKind: EvalOwnerKind, ownerId: string) {
  const invalidate = useInvalidateEval();
  const base = ownerKind === "agent" ? "agents" : "skills";
  return useMutation({
    mutationFn: (body: EvalRunStartInput = {}) => api.post<EvalRunStarted>(`/${base}/${ownerId}/eval-runs`, body),
    onSuccess: () => invalidate(ownerKind === "agent" ? [queryKeys.agent(ownerId)] : []),
  });
}

export function useRunAllEvals() {
  const invalidate = useInvalidateEval();
  return useMutation({
    mutationFn: () => api.post<EvalRunAllResult>("/eval-runs/run-all"),
    onSuccess: () => invalidate(),
  });
}

export function useEvalRun(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.evalRun(id),
    queryFn: () => api.get<EvalRunDetail>(`/eval-runs/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data && isActive(q.state.data) ? POLL_MS : false),
  });
}

export function useEvalDashboard(agentId: string | null | undefined, days: 7 | 30 | 90) {
  return useQuery({
    queryKey: queryKeys.evalDashboard(agentId, days),
    queryFn: () => api.get<EvalDashboard>(`/eval/dashboard/agents/${agentId}?days=${days}`),
    enabled: !!agentId,
    refetchInterval: (q) => (q.state.data?.recent_runs.some(isActive) ? POLL_MS : false),
  });
}

export function useEvalWorkspaceDashboard() {
  return useQuery({
    queryKey: queryKeys.evalWorkspace(),
    queryFn: () => api.get<EvalWorkspaceDashboard>("/eval/dashboard"),
    refetchInterval: (q) =>
      q.state.data?.recent_runs.some(isActive) || q.state.data?.agents.some((a) => a.last_run && isActive(a.last_run))
        ? POLL_MS
        : false,
  });
}

/** Set the agent to run B's recorded config: fields first, then skill links (A-2). */
export function usePromoteRunConfig(agentId: string) {
  const qc = useQueryClient();
  const invalidate = useInvalidateEval();
  const { data: skills } = useSkills();
  return useMutation({
    mutationFn: async (cfg: EvalConfigSnapshotView) => {
      await api.put<Agent>(`/agents/${agentId}`, {
        provider: cfg.provider,
        model: cfg.model,
        system_prompt: cfg.system_prompt,
        strategy: cfg.strategy,
        output_schema: cfg.output_schema,
        ci_fail_on: cfg.ci_fail_on,
        repo_intel: cfg.repo_intel,
      });
      const existing = new Set((skills ?? []).map((s) => s.id));
      const items = [...cfg.skills]
        .sort((a, b) => a.order - b.order)
        .filter((s) => existing.has(s.id))
        .map((s) => ({ skill_id: s.id, enabled: s.enabled }));
      await api.post(`/agents/${agentId}/skills`, { items });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.agents() });
      invalidate([queryKeys.agent(agentId), queryKeys.agentSkills(agentId)]);
    },
  });
}
