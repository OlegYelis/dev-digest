import { PrHistory, type PathPull } from '@devdigest/shared';
import { HISTORY_MAX_PRS, NOTE_MAX_FILES } from './constants.js';

/** Deterministic English note: "Touched `a`, `b` and 2 more." */
export function overlapNote(files: string[]): string {
  const shown = files.slice(0, NOTE_MAX_FILES).map((f) => `\`${f}\``);
  const rest = files.length - shown.length;
  return `Touched ${shown.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}.`;
}

/**
 * Groups per-path PRs into history items: merged only, not the PR itself, merged before this PR was
 * opened ("prior"), newest first, capped.
 * shortcut: history is read from the current base, so for an old PR newer commits can crowd its priors
 * out of the per-file commit window; query history at the PR's merge-base if that matters.
 */
export function toPrHistory(byPath: Record<string, PathPull[]>, selfNumber: number, openedAt?: Date | null): PrHistory {
  const before = openedAt?.getTime();
  const byNumber = new Map<number, { pr: PathPull & { mergedAt: string }; files: string[] }>();
  for (const [path, pulls] of Object.entries(byPath)) {
    for (const p of pulls) {
      if (p.mergedAt == null || p.number === selfNumber) continue;
      if (before !== undefined && Date.parse(p.mergedAt) >= before) continue;
      const entry = byNumber.get(p.number) ?? { pr: { ...p, mergedAt: p.mergedAt }, files: [] };
      if (!entry.files.includes(path)) entry.files.push(path);
      byNumber.set(p.number, entry);
    }
  }
  const history = [...byNumber.values()]
    .sort((a, b) => (a.pr.mergedAt === b.pr.mergedAt ? b.pr.number - a.pr.number : a.pr.mergedAt < b.pr.mergedAt ? 1 : -1))
    .slice(0, HISTORY_MAX_PRS)
    .map(({ pr, files }) => ({
      pr_number: pr.number,
      title: pr.title,
      merged_at: pr.mergedAt,
      author: pr.author,
      files_overlap: files,
      notes: overlapNote(files),
    }));
  return { history };
}
