import type { BlastRadius } from '@devdigest/shared';

/** Port other modules (PR brief) use to read a PR's blast radius. */
export interface BlastReader {
  get(workspaceId: string, prId: string): Promise<{ blast: BlastRadius; repoId: string; files: number }>;
}

/** Structural slice of the repo-intel facade that blast needs (no module/container import → no cycle). */
export interface BlastResult {
  changedSymbols: { name: string; file: string; kind: string }[];
  callers: { file: string; symbol: string; viaSymbol: string; line: number }[];
  impactedEndpoints: string[];
  factsByFile?: Record<string, { endpoints: string[]; crons: string[] }>;
  degraded?: boolean;
  reason?: NonNullable<BlastRadius['reason']>;
}

export interface BlastRepoIntel {
  getBlastRadius(repoId: string, changedFiles: string[]): Promise<BlastResult>;
  getIndexState(repoId: string): Promise<{ lastIndexedSha: string }>;
}
