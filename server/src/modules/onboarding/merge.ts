/** Pure: overlay the LLM narrative on the deterministic skeleton, filtering everything it invents. */
import type { OnboardingSection } from '@devdigest/shared';
import { NO_RUN_SCRIPTS, SECTION_KINDS, type OnboardingNarrative } from './constants.js';
import { filterBodyLinks, filterCommands } from './helpers.js';

export interface MergeContext {
  /** Walked ∪ indexed paths (AC-35). */
  fileSet: ReadonlySet<string>;
  scripts: { dir: string; name: string }[];
  hasRunFacts: boolean;
}

const MAX_LINKS = 4;

export function mergeNarrative(
  skeleton: OnboardingSection[],
  narrative: OnboardingNarrative,
  ctx: MergeContext,
): OnboardingSection[] {
  const scriptsByDir = new Map<string, Set<string>>();
  for (const s of ctx.scripts) {
    if (!scriptsByDir.has(s.dir)) scriptsByDir.set(s.dir, new Set());
    scriptsByDir.get(s.dir)!.add(s.name);
  }

  return SECTION_KINDS.map((kind) => {
    const base = skeleton.find((s) => s.kind === kind)!;
    const llm = narrative.sections.find((s) => s.kind === kind); // first per kind; unknown/dup never read
    // Graph sections without an index stay as the skeleton (AC-27).
    if (!llm || base.unavailable) return base;

    const notes = new Map(llm.items.map((i) => [i.path, i.note.replace(/\s+/g, ' ').trim()]));
    const merged: OnboardingSection = {
      ...base,
      body: filterBodyLinks(llm.body, ctx.fileSet).trim() || base.body,
      diagram: kind === 'architecture' ? llm.diagram?.trim() || null : null,
      links: llm.links.filter((l) => ctx.fileSet.has(l.path)).slice(0, MAX_LINKS),
      // The deterministic list is never reordered, extended or shortened (AC-25/26/51).
      files: base.files.map((f) => ({ ...f, note: notes.get(f.path) || null })),
      commands: kind === 'local_run' ? filterCommands(llm.commands, scriptsByDir) : [],
    };
    if (kind === 'local_run' && !ctx.hasRunFacts) {
      merged.body = NO_RUN_SCRIPTS;
      merged.commands = [];
    }
    return merged;
  });
}
