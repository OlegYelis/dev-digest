import { scanForInjection } from '@devdigest/reviewer-core';
import type { Skill, SkillSource, SkillType, SkillVersion } from '@devdigest/shared';
import type { LinkedAgent, SkillCounters, SkillRow, SkillVersionRow } from './repository.js';

/** Pure row → DTO mapping and rate math for the skills module. */

/** a / b, or null when there is nothing to divide by. */
export const ratio = (a: number, b: number): number | null => (b > 0 ? a / b : null);

export const pullRate = (c?: SkillCounters) => (c ? ratio(c.runs, c.agentRuns) : null);
export const acceptRate = (c?: SkillCounters) =>
  c ? ratio(c.accepted, c.accepted + c.dismissed) : null;

export function toSkillDto(row: SkillRow, agents: LinkedAgent[] = [], counters?: SkillCounters): Skill {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type as SkillType,
    source: row.source as SkillSource,
    body: row.body,
    enabled: row.enabled,
    version: row.version,
    evidence_files: row.evidenceFiles ?? null,
    agents,
    pull_rate: pullRate(counters),
    accept_rate: acceptRate(counters),
    injection: scanForInjection(row.name, row.description, row.body),
  };
}

export function toSkillVersionDto(row: SkillVersionRow): SkillVersion {
  return {
    version: row.version,
    body: row.body,
    message: row.message,
    created_at: row.createdAt.toISOString(),
  };
}
