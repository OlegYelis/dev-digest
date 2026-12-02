import type { FindingRecord, PrFile, SmartDiffResponse, SmartDiffRole } from "@devdigest/shared";

export interface JoinedGroup {
  role: SmartDiffRole;
  files: PrFile[];
}

/** Map server groups onto the PR's own files (they carry the patch). Group paths
 *  unknown to `prFiles` are skipped; `prFiles` missing from the groups (refresh
 *  race) are appended to core so nothing disappears. */
export function joinGroups(smart: SmartDiffResponse, prFiles: PrFile[]): JoinedGroup[] {
  const byPath = new Map(prFiles.map((f) => [f.path, f]));
  const used = new Set<string>();
  const groups: JoinedGroup[] = smart.groups.map((g) => ({
    role: g.role,
    files: g.files.flatMap((sf) => {
      const f = byPath.get(sf.path);
      if (!f) return [];
      used.add(sf.path);
      return [f];
    }),
  }));
  const rest = prFiles.filter((f) => !used.has(f.path));
  if (rest.length > 0) {
    const core = groups.find((g) => g.role === "core");
    if (core) core.files.push(...rest);
    else groups.unshift({ role: "core", files: rest });
  }
  return groups.filter((g) => g.files.length > 0);
}

/** Paths with at least one active (non-dismissed) finding. */
export function flaggedPaths(findings: FindingRecord[]): Set<string> {
  return new Set(findings.filter((f) => !f.dismissed_at).map((f) => f.file));
}

/** Files of a group that have findings. */
export function countFlagged(files: PrFile[], flagged: Set<string>): number {
  return files.filter((f) => flagged.has(f.path)).length;
}
