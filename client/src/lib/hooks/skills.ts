/* hooks/skills.ts — React Query hooks for the Skills section (list, editor,
   versions, stats, import) and the agent editor's Skills tab (links + order). */
"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api";
import { queryKeys } from "./keys";
import type {
  AgentSkillLink,
  Skill,
  SkillImportPreview,
  SkillSource,
  SkillStats,
  SkillType,
  SkillVersion,
} from "@devdigest/shared";

export function useSkills() {
  return useQuery({
    queryKey: queryKeys.skills(),
    queryFn: () => api.get<Skill[]>("/skills"),
  });
}

export function useSkill(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.skill(id),
    queryFn: () => api.get<Skill>(`/skills/${id}`),
    enabled: !!id,
  });
}

export function useSkillVersions(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.skillVersions(id),
    queryFn: () => api.get<SkillVersion[]>(`/skills/${id}/versions`),
    enabled: !!id,
  });
}

export function useSkillStats(id: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.skillStats(id),
    queryFn: () => api.get<SkillStats>(`/skills/${id}/stats`),
    enabled: !!id,
  });
}

export interface CreateSkillInput {
  name: string;
  description: string;
  type: SkillType;
  body: string;
  source?: SkillSource;
  enabled?: boolean;
  message?: string;
  evidence_files?: string[];
}

export function useCreateSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSkillInput) => api.post<Skill>("/skills", input),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.skills() });
      qc.setQueryData(queryKeys.skill(data.id), data);
    },
  });
}

export interface UpdateSkillInput {
  id: string;
  patch: Partial<Pick<Skill, "name" | "description" | "type" | "body" | "enabled">> & {
    /** Change note for the new version; only used when `body` changes. */
    message?: string;
  };
}

export function useUpdateSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, patch }: UpdateSkillInput) => api.put<Skill>(`/skills/${id}`, patch),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.skills() });
      qc.invalidateQueries({ queryKey: queryKeys.skillVersions(data.id) });
      qc.setQueryData(queryKeys.skill(data.id), data);
    },
  });
}

export function useDeleteSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/skills/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: queryKeys.skills() });
      qc.invalidateQueries({ queryKey: ["agent-skills"] });
      // No removeQueries(skill(id)): the still-mounted editor would refetch and
      // flash a 404 before the redirect; the stale entry is harmless.
    },
  });
}

export function useRestoreSkillVersion(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (version: number) =>
      api.post<Skill>(`/skills/${id}/versions/${version}/restore`),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: queryKeys.skills() });
      qc.invalidateQueries({ queryKey: queryKeys.skillVersions(id) });
      qc.setQueryData(queryKeys.skill(id), data);
    },
  });
}

export interface ImportPreviewInput {
  filename: string;
  content_base64: string;
}

/** Parses an uploaded .md/.zip server-side. Stores nothing — save via useCreateSkill. */
export function useImportSkillPreview() {
  return useMutation({
    mutationFn: (input: ImportPreviewInput) =>
      api.post<SkillImportPreview>("/skills/import/preview", input),
  });
}

/** Fetches a .md/.zip by URL server-side and parses it like a file. Stores nothing. */
export function useImportSkillUrl() {
  return useMutation({
    mutationFn: (url: string) => api.post<SkillImportPreview>("/skills/import/url", { url }),
  });
}

export function useAgentSkills(agentId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.agentSkills(agentId),
    queryFn: () => api.get<AgentSkillLink[]>(`/agents/${agentId}/skills`),
    enabled: !!agentId,
  });
}

export interface AgentSkillItem {
  skill_id: string;
  /** Checked → injected; unchecked rows keep their position. */
  enabled: boolean;
}

/** Replace the agent's ordered skill list (checked + unchecked). Optimistic; rolls back on error. */
export function useSetAgentSkills(agentId: string) {
  const qc = useQueryClient();
  const key = queryKeys.agentSkills(agentId);
  return useMutation({
    mutationFn: (items: AgentSkillItem[]) =>
      api.post<AgentSkillLink[]>(`/agents/${agentId}/skills`, { items }),
    onMutate: async (items) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<AgentSkillLink[]>(key);
      qc.setQueryData<AgentSkillLink[]>(
        key,
        items.map((it, order) => ({ agent_id: agentId, skill_id: it.skill_id, order, enabled: it.enabled })),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => qc.setQueryData(key, ctx?.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: key });
      // Skill cards / stats show "N agents".
      qc.invalidateQueries({ queryKey: queryKeys.skills() });
    },
  });
}
