/* hooks/keys.ts — the single source of React Query keys. Every query, mutation
   invalidation and cache write in lib/hooks builds its key here, so renaming a
   key can't silently break invalidation elsewhere. Components never import this:
   they use the hooks (incl. invalidation hooks) exported from the domain files. */

type Id = string | number | null | undefined;

export const queryKeys = {
  settings: () => ["settings"] as const,
  secretsStatus: () => ["secrets-status"] as const,

  repos: () => ["repos"] as const,
  pulls: (repoId: Id) => ["pulls", repoId] as const,
  pull: (prId: Id) => ["pull", prId] as const,
  context: (repoId: Id) => ["context", repoId] as const,
  contextDoc: (repoId: Id, path: Id) => ["context-doc", repoId, path] as const,
  contextAttachments: (kind: "agent" | "skill", id: Id) => ["context-attachments", kind, id] as const,
  onboarding: (repoId: Id) => ["onboarding", repoId] as const,
  repoIntelState: (repoId: Id) => ["repo-intel-state", repoId] as const,

  agents: () => ["agents"] as const,
  agent: (id: Id) => ["agent", id] as const,
  /** Prefix: matches every provider's model list. */
  providerModelsAll: () => ["provider-models"] as const,
  providerModels: (provider: Id) => ["provider-models", provider] as const,

  skills: () => ["skills"] as const,
  skill: (id: Id) => ["skill", id] as const,
  skillVersions: (id: Id) => ["skill-versions", id] as const,
  skillStats: (id: Id) => ["skill-stats", id] as const,
  agentSkills: (agentId: Id) => ["agent-skills", agentId] as const,
  conventions: (repoId: Id) => ["conventions", repoId] as const,

  prActiveRuns: (prId: Id) => ["pr-active-runs", prId] as const,
  prRuns: (prId: Id) => ["pr-runs", prId] as const,
  prIntent: (prId: Id) => ["pr-intent", prId] as const,
  prBrief: (prId: Id) => ["pr-brief", prId] as const,
  prHistory: (prId: Id) => ["pr-history", prId] as const,
  blastRadius: (prId: Id) => ["blast-radius", prId] as const,
  reviews: (prId: Id) => ["reviews", prId] as const,
  smartDiff: (prId: Id) => ["smart-diff", prId] as const,
  prComments: (prId: Id) => ["pr-comments", prId] as const,
  /** Prefix: every case list (any owner). */
  evalCasesAll: () => ["eval-cases"] as const,
  evalCases: (kind: Id, ownerId: Id) => ["eval-cases", kind, ownerId] as const,
  evalCase: (id: Id) => ["eval-case", id] as const,
  evalCaseDraft: (findingId: Id) => ["eval-case-draft", findingId] as const,
  evalRun: (id: Id) => ["eval-run", id] as const,
  /** Prefix: every agent's dashboard. */
  evalDashboardAll: () => ["eval-dashboard"] as const,
  evalDashboard: (agentId: Id, days: Id) => ["eval-dashboard", agentId, days] as const,
  evalWorkspace: () => ["eval-workspace"] as const,
  runTrace: (runId: Id) => ["run-trace", runId] as const,
};
