/** Pure helpers for the eval case modal. */
/** Highlight class of one unified-diff line: hunk header, added, removed or context. */
export function diffLineKind(line: string): "hunk" | "add" | "del" | "ctx" {
  if (line.startsWith("@@")) return "hunk";
  if (line.startsWith("+") && !line.startsWith("+++")) return "add";
  if (line.startsWith("-") && !line.startsWith("---")) return "del";
  return "ctx";
}
import type { EvalCaseInput, EvalExpectationItem, EvalOwnerKind } from "@devdigest/shared";
import { parsePatch } from "../diff-viewer/helpers";
import { CATEGORIES, EXPECTATION_KINDS, INVALID_JSON, LIMITS, SEVERITIES } from "./constants";

export type ParsedExpected = { ok: true; items: EvalExpectationItem[] } | { ok: false; message: string };

const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);

/** Validate one expected item; returns the first problem or null. */
function itemProblem(v: unknown, i: number): string | null {
  const at = `item ${i + 1}`;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return `${at}: must be an object`;
  const o = v as Record<string, unknown>;
  if (!(EXPECTATION_KINDS as readonly unknown[]).includes(o.expectation))
    return `${at}: expectation must be must_find or must_not_flag`;
  if (typeof o.file !== "string" || o.file === "") return `${at}: file is required`;
  if (!isInt(o.start_line) || o.start_line < 1) return `${at}: start_line must be an integer >= 1`;
  if (o.end_line !== undefined && (!isInt(o.end_line) || o.end_line < o.start_line))
    return `${at}: end_line must be an integer >= start_line`;
  if (o.severity !== undefined && !(SEVERITIES as readonly unknown[]).includes(o.severity))
    return `${at}: severity must be CRITICAL, WARNING or SUGGESTION`;
  if (o.category !== undefined && !(CATEGORIES as readonly unknown[]).includes(o.category))
    return `${at}: category is not valid`;
  if (o.title !== undefined && typeof o.title !== "string") return `${at}: title must be a string`;
  return null;
}

/** JSON text -> expectation items, or the first message describing what is wrong. */
export function parseExpected(text: string): ParsedExpected {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, message: INVALID_JSON };
  }
  if (!Array.isArray(data)) return { ok: false, message: "expected output must be an array" };
  if (data.length > LIMITS.expectations)
    return { ok: false, message: `at most ${LIMITS.expectations} items are allowed` };
  for (let i = 0; i < data.length; i++) {
    const p = itemProblem(data[i], i);
    if (p) return { ok: false, message: p };
  }
  return { ok: true, items: data as EvalExpectationItem[] };
}

export function skeletonItem(): EvalExpectationItem {
  return { expectation: "must_find", file: "", start_line: 1, end_line: 1, severity: "WARNING", category: "bug", title: "" };
}

/** Append one skeleton item to the editor text (an unparseable text is replaced by a fresh list). */
export function appendSkeleton(text: string): string {
  const parsed = parseExpected(text);
  const items = parsed.ok ? parsed.items : [];
  return JSON.stringify([...items, skeletonItem()], null, 2);
}

export interface DiffFile {
  path: string;
  /** Changed new-side line ranges, inclusive. */
  ranges: Array<[number, number]>;
}

const stripPrefix = (p: string) => p.replace(/^[ab]\//, "").replace(/\t.*$/, "");

/** Files of a raw unified diff with the new-side ranges of their added lines. */
export function filesFromDiff(raw: string): DiffFile[] {
  const lines = raw.split("\n");
  const patches: Array<{ path: string; lines: string[] }> = [];
  let cur: { path: string; lines: string[] } | null = null;
  let inHunk = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.startsWith("diff --git ")) {
      inHunk = false;
    } else if (l.startsWith("--- ") && (lines[i + 1] ?? "").startsWith("+++ ") && (lines[i + 2] ?? "").startsWith("@@")) {
      const to = stripPrefix(lines[i + 1]!.slice(4));
      const path = to === "/dev/null" ? stripPrefix(l.slice(4)) : to;
      cur = { path, lines: [] };
      patches.push(cur);
      inHunk = false;
      i++;
    } else if (l.startsWith("@@")) {
      inHunk = true;
      cur?.lines.push(l);
    } else if (inHunk) {
      cur?.lines.push(l);
    }
  }
  return patches
    .filter((p) => p.lines.length > 0)
    .map((p) => {
      const ranges: Array<[number, number]> = [];
      for (const ln of parsePatch(p.lines.join("\n"))) {
        if (ln.kind !== "add" || ln.newNo === undefined) continue;
        const last = ranges[ranges.length - 1];
        if (last && last[1] === ln.newNo - 1) last[1] = ln.newNo;
        else ranges.push([ln.newNo, ln.newNo]);
      }
      return { path: p.path, ranges };
    });
}

export interface CaseForm {
  ownerKind: EvalOwnerKind;
  ownerId: string;
  name: string;
  diff: string;
  prTitle: string;
  prBody: string;
  expectedText: string;
  /** Kept from the draft / existing case; absent for manual cases. */
  sourceFindingId?: string;
}

export function toInput(form: CaseForm, items: EvalExpectationItem[]): EvalCaseInput {
  return {
    owner_kind: form.ownerKind,
    owner_id: form.ownerId,
    name: form.name.trim(),
    input_diff: form.diff,
    input_meta: {
      ...(form.prTitle ? { pr_title: form.prTitle } : {}),
      ...(form.prBody ? { pr_body: form.prBody } : {}),
      ...(form.sourceFindingId ? { source_finding_id: form.sourceFindingId } : {}),
    },
    expected_output: items,
  };
}

/** Initial form values from an existing case / draft. */
export function formFromInput(init: EvalCaseInput | undefined, ownerKind: EvalOwnerKind, ownerId: string): CaseForm {
  const meta = (init?.input_meta ?? {}) as { pr_title?: string; pr_body?: string; source_finding_id?: string };
  const exp = init?.expected_output;
  return {
    ownerKind,
    ownerId,
    name: init?.name ?? "",
    diff: init?.input_diff ?? "",
    prTitle: meta.pr_title ?? "",
    prBody: meta.pr_body ?? "",
    expectedText: JSON.stringify(Array.isArray(exp) ? exp : [], null, 2),
    sourceFindingId: meta.source_finding_id,
  };
}
