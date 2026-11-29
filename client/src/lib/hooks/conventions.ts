/* hooks/conventions.ts — React Query hooks for the Conventions extractor (scan runs server-side as a job):
   per-repo scan (candidates + sample count + scan time), (re-)scan, accept/edit (PATCH) and reject (DELETE). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { queryKeys } from "./keys";
import type { ConventionCandidate, ConventionScan } from "@devdigest/shared";

const SCAN_POLL_MS = 1500;

export function useConventions(repoId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.conventions(repoId),
    queryFn: () => api.get<ConventionScan>(`/repos/${repoId}/conventions`),
    enabled: !!repoId,
    // The scan is a background job: poll while it runs, stop once idle/failed.
    refetchInterval: (q) => (q.state.data?.status === "running" ? SCAN_POLL_MS : false),
  });
}

export function useExtractConventions(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<ConventionScan>(`/repos/${repoId}/conventions/extract`),
    onSuccess: (data) => qc.setQueryData(queryKeys.conventions(repoId), data),
  });
}

export interface UpdateConventionInput {
  id: string;
  patch: Partial<Pick<ConventionCandidate, "rule" | "accepted">>;
}

export function useUpdateConvention(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: UpdateConventionInput) =>
      api.patch<ConventionCandidate>(`/conventions/${id}`, patch),
    onSuccess: (row) =>
      qc.setQueryData<ConventionScan>(queryKeys.conventions(repoId), (scan) =>
        scan && { ...scan, candidates: scan.candidates.map((c) => (c.id === row.id ? row : c)) },
      ),
  });
}

export function useDeleteConvention(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: true }>(`/conventions/${id}`),
    onSuccess: (_res, id) =>
      qc.setQueryData<ConventionScan>(queryKeys.conventions(repoId), (scan) =>
        scan && { ...scan, candidates: scan.candidates.filter((c) => c.id !== id) },
      ),
  });
}
