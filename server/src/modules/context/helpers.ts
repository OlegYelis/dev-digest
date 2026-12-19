import picomatch from 'picomatch';
import { PROJECT_CONTEXT_LIMITS } from '@devdigest/shared';
import { DOC_TYPES, EXCLUDED_SEGMENTS, FORBIDDEN_PATH_CHARS, TOKEN_CHARS } from './constants.js';

/** Pure path/glob/count helpers for the project-context module. */

export type DocType = (typeof DOC_TYPES)[number];

/** Repo-relative `.md` path with no traversal, excluded dirs or delimiter-breaking characters. */
export function isValidDocPath(path: string): boolean {
  if (!path || path.length > PROJECT_CONTEXT_LIMITS.maxPathChars) return false;
  if (path.startsWith('/') || FORBIDDEN_PATH_CHARS.test(path)) return false;
  if (!path.endsWith('.md')) return false;
  const segs = path.split('/');
  return !segs.some((s) => s === '' || s === '.' || s === '..' || (EXCLUDED_SEGMENTS as readonly string[]).includes(s));
}

const matcherCache = new Map<string, (p: string) => boolean>();

/** Matchers are compiled once per distinct glob list. */
export function matchesSearchGlobs(path: string, globs: string[]): boolean {
  const key = globs.join('\n');
  let m = matcherCache.get(key);
  if (!m) {
    m = picomatch(globs, { dot: true });
    matcherCache.set(key, m);
  }
  return m(path);
}

/** Closest of specs/docs/insights among the directory segments, or null. */
export function docType(path: string): DocType | null {
  const dirs = path.split('/').slice(0, -1);
  for (let i = dirs.length - 1; i >= 0; i--) {
    if ((DOC_TYPES as readonly string[]).includes(dirs[i]!)) return dirs[i] as DocType;
  }
  return null;
}

export const estimateTokens = (chars: number): number => Math.ceil(chars / TOKEN_CHARS);

/** Dedupe (first wins), cap the count, and require every path to be valid. */
export function validatePathList(paths: string[]): { ok: string[] } | { error: string } {
  const ok = [...new Set(paths)];
  if (ok.length > PROJECT_CONTEXT_LIMITS.maxAttachedPaths) {
    return { error: `At most ${PROJECT_CONTEXT_LIMITS.maxAttachedPaths} documents can be attached` };
  }
  const bad = ok.find((p) => !isValidDocPath(p));
  return bad === undefined ? { ok } : { error: `Invalid document path: ${bad}` };
}

/** Distinct agents per path: direct attach, or via a skill that is enabled, not flagged and linked+checked. */
export function countUsedBy(
  agents: { id: string; contextPaths: string[] }[],
  skills: { id: string; enabled: boolean; flagged: boolean; contextPaths: string[] }[],
  links: { agentId: string; skillId: string; enabled: boolean }[],
): Map<string, number> {
  const users = new Map<string, Set<string>>();
  const add = (path: string, agentId: string) => {
    if (!users.has(path)) users.set(path, new Set());
    users.get(path)!.add(agentId);
  };
  for (const a of agents) a.contextPaths.forEach((p) => add(p, a.id));
  const live = new Map(skills.filter((s) => s.enabled && !s.flagged).map((s) => [s.id, s]));
  for (const l of links) {
    const s = l.enabled ? live.get(l.skillId) : undefined;
    s?.contextPaths.forEach((p) => add(p, l.agentId));
  }
  return new Map([...users].map(([p, set]) => [p, set.size]));
}
