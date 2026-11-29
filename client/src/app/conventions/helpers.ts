import type { ConventionCandidate } from "@devdigest/shared";

/** Kebab-case skill name derived from the repo name (server requires kebab-case, ≤64). */
export function defaultSkillName(repoName: string): string {
  const base = repoName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${base || "repo"}-conventions`.slice(0, 64).replace(/-+$/, "");
}

/** Markdown skill body: a heading, then one bullet per rule citing its evidence file. */
export function buildSkillBody(heading: string, accepted: ConventionCandidate[]): string {
  const rules = accepted.map((c) => `- ${c.rule.trim()} (\`${c.evidence_path}\`)`);
  return `# ${heading}\n\n${rules.join("\n")}\n`;
}

/** Unique evidence paths, in rule order. */
export const evidenceFiles = (accepted: ConventionCandidate[]) => [
  ...new Set(accepted.map((c) => c.evidence_path).filter(Boolean)),
];
