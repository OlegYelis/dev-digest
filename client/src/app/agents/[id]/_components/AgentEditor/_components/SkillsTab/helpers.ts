import type { AgentSkillLink, Skill } from "@devdigest/shared";

export interface SkillRow {
  skill: Skill;
  /** Checked → injected into this agent's prompt (in row order). */
  linked: boolean;
}

/** Rows saved for the agent: one ordered list, checked or not (`POST /agents/:id/skills`). */
export interface SkillListItem {
  skill_id: string;
  enabled: boolean;
}

/** The agent's saved list in `order` (checked + unchecked), then never-listed skills by name.
    A skill flagged by the injection scan is always unchecked (the server refuses to check it),
    so the next save also unchecks a skill that got flagged after it was linked. */
export function buildRows(skills: Skill[], links: AgentSkillLink[]): SkillRow[] {
  const byId = new Map(skills.map((sk) => [sk.id, sk]));
  const listed = [...links]
    .sort((a, b) => a.order - b.order)
    .flatMap((l) => {
      const skill = byId.get(l.skill_id);
      return skill ? [{ skill, linked: l.enabled && skill.injection.length === 0 }] : [];
    });
  const listedIds = new Set(links.map((l) => l.skill_id));
  const rest = skills
    .filter((sk) => !listedIds.has(sk.id))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((skill) => ({ skill, linked: false }));
  return [...listed, ...rest];
}

/** The full list as saved — every row keeps its position, only `enabled` differs. */
export function toItems(rows: SkillRow[]): SkillListItem[] {
  return rows.map((r) => ({ skill_id: r.skill.id, enabled: r.linked }));
}

/** Check/uncheck in place — the row never moves. */
export function toggle(rows: SkillRow[], id: string): SkillRow[] {
  return rows.map((r) => (r.skill.id === id ? { ...r, linked: !r.linked } : r));
}

/** Move the item at `from` to index `to`; out-of-range → unchanged copy. */
export function move<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}
