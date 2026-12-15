/** Link to Files changed with a brief target; keeps other query params except `trace` and a stale target. */
export function targetHref(
  repoId: string,
  number: string | number,
  search: string,
  path: string,
  line: number | null,
): string {
  const sp = new URLSearchParams(search);
  sp.delete("trace");
  sp.set("tab", "diff");
  sp.set("file", path);
  if (line != null) sp.set("line", String(line));
  else sp.delete("line");
  return `/repos/${repoId}/pulls/${number}?${sp.toString()}`;
}
