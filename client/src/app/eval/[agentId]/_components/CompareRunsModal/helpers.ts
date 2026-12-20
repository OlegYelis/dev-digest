import type { Agent, AgentSkillLink, EvalConfigSnapshotView, EvalRunSummary } from "@devdigest/shared";

/** Older run first (A), newer second (B). */
export const orderRuns = <T extends Pick<EvalRunSummary, "started_at">>(x: T, y: T): [T, T] =>
  x.started_at <= y.started_at ? [x, y] : [y, x];

/** Signed whole-point delta (new - old); null when either side has no value. */
export const deltaPts = (oldV: number | null, newV: number | null): number | null =>
  oldV == null || newV == null ? null : Math.round(newV * 100) - Math.round(oldV * 100);

/** Cost change "▲$0.002" / "▼$0.001"; null when either side is unknown or unchanged. */
export const costDelta = (oldV: number | null, newV: number | null, fmt: (v: number) => string): string | null =>
  oldV == null || newV == null || oldV === newV ? null : `${newV > oldV ? "▲" : "▼"}${fmt(Math.abs(newV - oldV))}`;


/** True when applying run B's config would change nothing (the PUT fields and the ordered skill links, P-6/A-2).
    Skills deleted since the run (not in `existingSkillIds`) are dropped from the run's list first. */
export function configEqualsCurrent(
  cfg: EvalConfigSnapshotView,
  agent: Agent,
  links: Pick<AgentSkillLink, "skill_id" | "enabled" | "order">[],
  existingSkillIds: ReadonlySet<string>,
): boolean {
  const fieldsEqual =
    cfg.provider === agent.provider &&
    cfg.model === agent.model &&
    cfg.system_prompt === agent.system_prompt &&
    cfg.strategy === agent.strategy &&
    cfg.ci_fail_on === agent.ci_fail_on &&
    cfg.repo_intel === agent.repo_intel &&
    JSON.stringify(cfg.output_schema ?? null) === JSON.stringify(agent.output_schema ?? null);
  if (!fieldsEqual) return false;
  const want = [...cfg.skills].sort((a, b) => a.order - b.order).filter((s) => existingSkillIds.has(s.id)).map((s) => `${s.id}:${s.enabled}`);
  const have = [...links].sort((a, b) => a.order - b.order).map((l) => `${l.skill_id}:${l.enabled}`);
  return want.length === have.length && want.every((x, i) => x === have[i]);
}
