/* hooks/core.ts — typed React Query hooks over the F1 API (contracts):
   settings, secrets, repos, pulls, and project context. Scaffolding screens use
   these; feature-domain hooks live in the sibling files (agents/reviews/trace/…)
   and are re-exported alongside these from hooks/index.ts. */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { queryKeys } from "./keys";
import type { ContextPaths } from "@devdigest/shared";
import type {
  Settings,
  SettingsUpdate,
  ConnTestProvider,
  ConnTestResult,
  SecretsStatus,
  Repo,
  PrMeta,
  PrDetail,
  SpecFile,
  IndexStatus,
  PrHistory,
} from "../types";

// ---- Settings (F1: GET/PUT /settings, POST /settings/test-connection) ----
export function useSettings() {
  return useQuery({
    queryKey: queryKeys.settings(),
    queryFn: () => api.get<Settings>("/settings"),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: SettingsUpdate) => api.put<Settings>("/settings", patch),
    onSuccess: (data) => qc.setQueryData(queryKeys.settings(), data),
  });
}

export function useTestConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ConnTestProvider | { provider: ConnTestProvider; key?: string }) => {
      const body = typeof input === "string" ? { provider: input } : input;
      return api.post<ConnTestResult>("/settings/test-connection", body);
    },
    // Saving/validating a provider key can change which models resolve — drop the
    // cached (possibly empty) model lists so the agent picker refetches, and
    // refresh the "Configured / Not set" key-status badges.
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: queryKeys.providerModelsAll() });
        qc.invalidateQueries({ queryKey: queryKeys.secretsStatus() });
      }
    },
  });
}

/** Which provider keys are configured (booleans only — never the values). */
export function useSecretsStatus() {
  return useQuery({
    queryKey: queryKeys.secretsStatus(),
    queryFn: () => api.get<SecretsStatus>("/settings/secrets-status"),
    staleTime: 30_000,
  });
}

// ---- Repos (F1: GET/POST /repos, refresh, delete) ----
export function useRepos() {
  return useQuery({
    queryKey: queryKeys.repos(),
    queryFn: () => api.get<Repo[]>("/repos"),
  });
}

export function useAddRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (url: string) => api.post<Repo>("/repos", { url }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.repos() }),
  });
}

export function useRefreshRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (repoId: string) => api.post<Repo>(`/repos/${repoId}/refresh`),
    onSuccess: (_d, repoId) => {
      qc.invalidateQueries({ queryKey: queryKeys.repos() });
      qc.invalidateQueries({ queryKey: queryKeys.pulls(repoId) });
    },
  });
}

export function useDeleteRepo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (repoId: string) => api.del<{ deleted: string }>(`/repos/${repoId}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.repos() }),
  });
}

// ---- Pull requests (F1: GET /repos/:id/pulls, GET /pulls/:id) ----
export function usePulls(repoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.pulls(repoId),
    queryFn: () => api.get<PrMeta[]>(`/repos/${repoId}/pulls`),
    enabled: !!repoId,
    // Auto-refresh PR statuses: re-sync from GitHub every 60s while the page is
    // open, and whenever the window regains focus.
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Routes are keyed by PR number, but every PR API is keyed by the row's uuid —
   resolve number → uuid via the (cached) pulls list. */
export function usePrIdByNumber(repoId: string | null | undefined, prNumber: number) {
  const { data: pulls, isLoading } = usePulls(repoId);
  const prId = pulls?.find((p) => p.number === prNumber)?.id ?? null;
  return { prId, isLoading };
}

export function usePullDetail(prId: string | number | null | undefined) {
  return useQuery({
    queryKey: queryKeys.pull(prId),
    queryFn: () => api.get<PrDetail>(`/pulls/${prId}`),
    enabled: prId != null,
  });
}

/** Prior merged PRs that touched the same files (GET /pulls/:id/history). No retry: GitHub errors are shown inline. */
export function usePrHistory(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prHistory(prId),
    queryFn: () => api.get<PrHistory>(`/pulls/${prId}/history`),
    enabled: !!prId,
    retry: false,
    staleTime: 5 * 60_000,
  });
}

// ---- Project Context (A3 contract; safe to call once API exposes it) ----
export function useContextFiles(repoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.context(repoId),
    queryFn: () => api.get<SpecFile[]>(`/repos/${repoId}/context`),
    enabled: !!repoId,
  });
}

export function useReindexContext() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (repoId: string) => api.post<IndexStatus>(`/repos/${repoId}/context/reindex`),
    onSuccess: (_d, repoId) => qc.invalidateQueries({ queryKey: queryKeys.context(repoId) }),
  });
}

export function useContextDoc(repoId: string | null | undefined, path: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.contextDoc(repoId, path),
    queryFn: () =>
      api.get<SpecFile>(`/repos/${repoId}/context/doc?path=${encodeURIComponent(path ?? "")}`),
    enabled: !!repoId && !!path,
  });
}

/** Local edit save. Writes the returned doc into the cache; the list refreshes (edited flag). */
export function useSaveContextEdit(repoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { path: string; content: string }) =>
      api.put<SpecFile>(`/repos/${repoId}/context/doc`, v),
    onSuccess: (doc, v) => {
      qc.setQueryData(queryKeys.contextDoc(repoId, v.path), doc);
      qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
    },
  });
}

/** Discard the local edit; the response is the committed text. */
export function useDiscardContextEdit(repoId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (path: string) =>
      api.del<SpecFile>(`/repos/${repoId}/context/doc?path=${encodeURIComponent(path)}`),
    onSuccess: (doc, path) => {
      qc.setQueryData(queryKeys.contextDoc(repoId, path), doc);
      qc.invalidateQueries({ queryKey: queryKeys.context(repoId) });
    },
  });
}

export function useContextAttachments(kind: "agent" | "skill", id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.contextAttachments(kind, id),
    queryFn: () => api.get<ContextPaths>(`/${kind}s/${id}/context`),
    enabled: !!id,
  });
}

/** Replace the ordered attachment list. Optimistic; rolls back on error. */
export function useSetContextAttachments(kind: "agent" | "skill", id: string) {
  const qc = useQueryClient();
  const key = queryKeys.contextAttachments(kind, id);
  return useMutation({
    mutationFn: (paths: string[]) => api.put<ContextPaths>(`/${kind}s/${id}/context`, { paths }),
    onMutate: async (paths) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ContextPaths>(key);
      qc.setQueryData<ContextPaths>(key, { paths });
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key });
      // used_by counts in the doc list.
      qc.invalidateQueries({ queryKey: ["context"] });
    },
  });
}
