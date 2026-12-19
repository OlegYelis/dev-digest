/* hooks/brief.ts — React Query hooks for the PR Brief (read cached, generate on demand). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { queryKeys } from "./keys";
import type { PrBriefRecord } from "@devdigest/shared";

// ---- Stored brief (null until generated) ----
export function usePrBrief(prId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.prBrief(prId),
    queryFn: () => api.get<PrBriefRecord | null>(`/pulls/${prId}/brief`),
    enabled: !!prId,
  });
}

/** (Re-)generate the brief; the response replaces the cached record. */
export function useGenerateBrief(prId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<PrBriefRecord>(`/pulls/${prId}/brief`),
    onSuccess: (rec) => qc.setQueryData(queryKeys.prBrief(prId), rec),
  });
}
