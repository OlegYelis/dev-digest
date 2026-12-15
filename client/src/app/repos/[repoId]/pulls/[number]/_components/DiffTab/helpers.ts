import type { FindingRecord, PrFile, Severity, SmartDiffResponse, SmartDiffRole } from "@devdigest/shared";
import type { DiffTarget } from "@/components/diff-viewer";
import { maxSeverity, worstSeverity } from "@/lib/severity";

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

/** Worst active (non-dismissed) finding severity per path. */
export function flaggedPaths(findings: FindingRecord[]): Map<string, Severity> {
  const byPath = new Map<string, FindingRecord[]>();
  for (const f of findings) byPath.set(f.file, [...(byPath.get(f.file) ?? []), f]);
  const out = new Map<string, Severity>();
  for (const [path, list] of byPath) {
    const sev = worstSeverity(list);
    if (sev) out.set(path, sev);
  }
  return out;
}

/** Files of a group that have findings, and the worst severity among them. */
export function countFlagged(
  files: PrFile[],
  flagged: Map<string, Severity>,
): { count: number; severity: Severity | null } {
  let count = 0;
  let severity: Severity | null = null;
  for (const f of files) {
    const sev = flagged.get(f.path);
    if (!sev) continue;
    count++;
    severity = maxSeverity(severity, sev);
  }
  return { count, severity };
}

/** URL `file`/`line` → target. Missing file → null; a bad `line` (not a positive integer) → header (line null).
 *  The path is never trusted: DiffTab only acts on it when it matches one of the PR's files. */
export function parseTarget(file: string | null, line: string | null): DiffTarget | null {
  if (!file) return null;
  const n = line !== null && /^\d+$/.test(line) ? Number(line) : 0;
  return { path: file, line: n > 0 ? n : null };
}
