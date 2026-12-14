/* hooks/onboarding.ts — React Query hooks for the onboarding tour.
     GET  /repos/:id/onboarding           → Onboarding (404 = not generated yet → null)
     POST /repos/:id/onboarding/generate  → Onboarding (synchronous) */
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "../api";
import type { Onboarding } from "../types";
import { queryKeys } from "./keys";

export function useOnboarding(repoId: string | null | undefined) {
  return useQuery<Onboarding | null>({
    queryKey: queryKeys.onboarding(repoId),
    queryFn: async () => {
      try {
        return await api.get<Onboarding>(`/repos/${repoId}/onboarding`);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    enabled: !!repoId,
  });
}

export function useGenerateOnboarding(repoId: string | null | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<Onboarding>(`/repos/${repoId}/onboarding/generate`),
    onSuccess: (data) => qc.setQueryData(queryKeys.onboarding(repoId), data),
  });
}
