import type { ConventionCandidate, ConventionScan } from '@devdigest/shared';
import type { ConventionExtraction } from './constants.js';
import type { ConventionRow } from './repository.js';

/** Pure helpers for the conventions module. */

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Keep only candidates whose snippet really appears (whitespace-insensitive)
 * in a file we sent to the model — the model can't invent evidence.
 */
export function groundCandidates(
  candidates: ConventionExtraction['conventions'],
  files: Map<string, string>,
): ConventionExtraction['conventions'] {
  const normFiles = new Map([...files].map(([p, c]) => [p, norm(c)]));
  return candidates.filter((c) => {
    const content = normFiles.get(c.evidence_path);
    const snippet = norm(c.evidence_snippet);
    return !!content && snippet.length > 0 && !!c.rule.trim() && content.includes(snippet);
  });
}

export function toConventionDto(row: ConventionRow): ConventionCandidate {
  return {
    id: row.id,
    rule: row.rule,
    evidence_path: row.evidencePath ?? '',
    evidence_snippet: row.evidenceSnippet ?? '',
    confidence: row.confidence ?? 0,
    accepted: row.accepted,
  };
}

/** User prompt for step 2: each file fenced under its path. */
export function filesPrompt(files: Map<string, string>): string {
  return [...files]
    .map(([path, content]) => `### ${path}\n\`\`\`\n${content}\n\`\`\``)
    .join('\n\n');
}

/** Rows of one repo → the scan DTO. Every row of a scan shares sample_files/created_at. */
export function toConventionScan(
  rows: ConventionRow[],
): Pick<ConventionScan, 'candidates' | 'sample_files' | 'scanned_at'> {
  const latest = rows.reduce<ConventionRow | undefined>(
    (a, r) => (!a || r.createdAt > a.createdAt ? r : a),
    undefined,
  );
  return {
    candidates: rows.map(toConventionDto),
    sample_files: latest?.sampleFiles ?? 0,
    scanned_at: latest ? latest.createdAt.toISOString() : null,
  };
}
