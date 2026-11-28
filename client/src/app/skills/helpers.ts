/** Pure helpers shared by the /skills routes (grid, sidebar, cards, Stats tab). */
import type { Skill } from "@devdigest/shared";

/** 0..1 rate → "74%"; null/undefined (no data) → "—". */
export function formatRate(rate: number | null | undefined): string {
  return rate == null ? "—" : `${Math.round(rate * 100)}%`;
}

/** Case-insensitive match on name or description; blank query → all. */
export function filterSkills(skills: Skill[], query: string): Skill[] {
  const q = query.trim().toLowerCase();
  if (!q) return skills;
  return skills.filter((sk) => sk.name.toLowerCase().includes(q) || sk.description.toLowerCase().includes(q));
}
