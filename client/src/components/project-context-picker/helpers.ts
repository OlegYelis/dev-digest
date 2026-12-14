import type { SpecFile } from "@devdigest/shared";
import { DOC_TYPE_ORDER } from "./constants";

export interface DocRow {
  path: string;
  type: NonNullable<SpecFile["type"]>;
  tokens: number;
  attached: boolean;
  /** Attached path that no longer exists in the active repository (EC-4). */
  notFound: boolean;
}

/** Attached rows first in saved order (missing ones flagged), then the rest grouped
    specs → docs → insights and sorted by path (AC-14). */
export function buildRows(docs: SpecFile[], attached: string[]): DocRow[] {
  const byPath = new Map(docs.map((d) => [d.path, d]));
  const head: DocRow[] = attached.map((path) => {
    const d = byPath.get(path);
    return { path, type: d?.type ?? "docs", tokens: d?.tokens ?? 0, attached: true, notFound: !d };
  });
  const taken = new Set(attached);
  const rank = (t: DocRow["type"]) => DOC_TYPE_ORDER.indexOf(t);
  const rest = docs
    .filter((d) => !taken.has(d.path))
    .map((d): DocRow => ({ path: d.path, type: d.type ?? "docs", tokens: d.tokens ?? 0, attached: false, notFound: false }))
    .sort((a, b) => rank(a.type) - rank(b.type) || a.path.localeCompare(b.path));
  return [...head, ...rest];
}

/** Attach (append) or detach a path in the ordered attached list. */
export function toggle(paths: string[], path: string): string[] {
  return paths.includes(path) ? paths.filter((p) => p !== path) : [...paths, path];
}

/** Move the attached `from` onto the position of attached `to`. A path that is not
    attached on either side → unchanged (EC-18: unattached order is derived). */
export function move(paths: string[], from: string, to: string): string[] {
  const i = paths.indexOf(from);
  const j = paths.indexOf(to);
  if (i < 0 || j < 0 || i === j) return paths;
  const next = [...paths];
  next.splice(i, 1);
  next.splice(j, 0, from);
  return next;
}

/** Keyboard alternative to drag: move one position up (-1) / down (+1). */
export function shift(paths: string[], path: string, delta: -1 | 1): string[] {
  const i = paths.indexOf(path);
  const to = paths[i + delta];
  return i < 0 || to === undefined ? paths : move(paths, path, to);
}

/** Case-insensitive path filter (AC-17). */
export function filterRows(rows: DocRow[], q: string): DocRow[] {
  const needle = q.trim().toLowerCase();
  return needle ? rows.filter((r) => r.path.toLowerCase().includes(needle)) : rows;
}

/** Tokens of the owner's attached documents that exist in the repo (AC-16). */
export function attachedTokens(rows: DocRow[]): number {
  return rows.reduce((n, r) => (r.attached && !r.notFound ? n + r.tokens : n), 0);
}

/** `specs/a/b.md` → `{ name: "b.md", dir: "specs/a/" }`. */
export function splitPath(path: string): { name: string; dir: string } {
  const i = path.lastIndexOf("/");
  return { name: path.slice(i + 1), dir: path.slice(0, i + 1) };
}
