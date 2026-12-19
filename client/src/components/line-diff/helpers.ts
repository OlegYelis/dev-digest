export interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
}

/** Line diff old → new via LCS on the part between the common head and tail lines.
    Deletions are listed before additions at a change.
    shortcut: O(n·m) table on the changed middle, fine for bodies of hundreds of lines; use Myers if they get huge. */
export function lineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n");
  const b = newText.split("\n");
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;

  const am = a.slice(head, a.length - tail);
  const bm = b.slice(head, b.length - tail);
  const w = bm.length + 1;
  // lcs[i * w + j] = LCS length of am[i..] and bm[j..]; the `!`s are in-bounds reads.
  const lcs = new Array<number>((am.length + 1) * w).fill(0);
  const at = (i: number, j: number) => lcs[i * w + j]!;
  for (let i = am.length - 1; i >= 0; i--)
    for (let j = bm.length - 1; j >= 0; j--)
      lcs[i * w + j] = am[i] === bm[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));

  const out: DiffLine[] = a.slice(0, head).map((text) => ({ kind: "same", text }));
  let i = 0;
  let j = 0;
  while (i < am.length && j < bm.length) {
    if (am[i] === bm[j]) {
      out.push({ kind: "same", text: am[i]! });
      i++;
      j++;
    } else if (at(i + 1, j) >= at(i, j + 1)) out.push({ kind: "del", text: am[i++]! });
    else out.push({ kind: "add", text: bm[j++]! });
  }
  while (i < am.length) out.push({ kind: "del", text: am[i++]! });
  while (j < bm.length) out.push({ kind: "add", text: bm[j++]! });
  for (const text of a.slice(a.length - tail)) out.push({ kind: "same", text });
  return out;
}
