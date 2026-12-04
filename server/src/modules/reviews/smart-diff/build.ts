import type { SmartDiffResponse, SmartDiffRole } from '@devdigest/shared';
import { SMART_DIFF_ROLE_ORDER } from '../constants.js';
import { classifyFile } from './classify.js';

interface ReviewInput {
  id: string;
  agentId: string | null;
  kind: string;
  findings: { file: string; startLine: number; dismissedAt: Date | null }[];
}

/**
 * file → ascending unique start lines of active findings. Input is newest-first;
 * only each agent's latest `review` counts (same rule as the PR list and the client).
 */
export function findingLinesByFile(reviews: ReviewInput[]): Map<string, number[]> {
  const seen = new Set<string>();
  const out = new Map<string, Set<number>>();
  for (const r of reviews) {
    if (r.kind !== 'review') continue;
    const key = r.agentId ?? r.id;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const f of r.findings) {
      if (f.dismissedAt) continue;
      let set = out.get(f.file);
      if (!set) out.set(f.file, (set = new Set()));
      set.add(f.startLine);
    }
  }
  return new Map([...out].map(([file, set]) => [file, [...set].sort((a, b) => a - b)]));
}

export function buildSmartDiff(
  files: { path: string; additions: number; deletions: number }[],
  linesByFile: Map<string, number[]>,
): SmartDiffResponse {
  const byRole = new Map<SmartDiffRole, SmartDiffResponse['groups'][number]['files']>();
  let total = 0;
  for (const f of files) {
    total += f.additions + f.deletions;
    const role = classifyFile(f.path);
    const list = byRole.get(role) ?? [];
    list.push({
      path: f.path,
      additions: f.additions,
      deletions: f.deletions,
      finding_lines: linesByFile.get(f.path) ?? [],
    });
    byRole.set(role, list);
  }
  return {
    groups: SMART_DIFF_ROLE_ORDER.flatMap((role) => {
      const list = byRole.get(role);
      return list ? [{ role, files: list }] : [];
    }),
    split_suggestion: { too_big: false, total_lines: total, proposed_splits: [] },
  };
}
