export type IssueRef = { owner: string; name: string; number: number };

/**
 * Issue references in PR text: closing keywords first (`fixes #1`,
 * `closes o/r#2`), then github.com/o/r/issues/N URLs, then plain `#N`.
 * De-duplicated, capped.
 */
export function extractIssueRefs(
  text: string,
  defaultRepo: { owner: string; name: string },
  cap: number,
): IssueRef[] {
  const out: IssueRef[] = [];
  const seen = new Set<string>();
  const add = (owner: string, name: string, n: string) => {
    const key = `${owner}/${name}#${Number(n)}`.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ owner, name, number: Number(n) });
  };
  const split = (s: string | undefined) => {
    const [o, r] = (s ?? '').split('/');
    return o && r ? { owner: o, name: r } : defaultRepo;
  };
  for (const m of text.matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+((?:[\w.-]+\/[\w.-]+)?)#(\d+)/gi)) {
    const r = split(m[1]);
    add(r.owner, r.name, m[2]!);
  }
  for (const m of text.matchAll(/github\.com\/([\w.-]+)\/([\w.-]+)\/issues\/(\d+)/gi)) {
    add(m[1]!, m[2]!, m[3]!);
  }
  for (const m of text.matchAll(/(?<![\w/&])#(\d+)\b/g)) add(defaultRepo.owner, defaultRepo.name, m[1]!);
  return out.slice(0, cap);
}
