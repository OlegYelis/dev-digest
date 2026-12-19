import type { BlastRadius, ChatMessage, LLMProvider, PrBriefStored, StructuredRequest } from '@devdigest/shared';
import { classifyFile, wrapUntrusted } from '@devdigest/reviewer-core';
import {
  BLAST_PATHS_MAX,
  BLAST_SUMMARY_MAX,
  BLAST_UNAVAILABLE,
  BODY_MAX,
  BRIEF_SCHEMA_NAME,
  BriefOutput,
  DOCS_TOTAL_MAX,
  DOC_MAX,
  EXPLANATION_MAX,
  FILE_ROWS_MAX,
  ISSUE_MAX,
  LLM_ATTEMPT_TIMEOUT_MS,
  LLM_DEADLINE_MS,
  LLM_MAX_RETRIES,
  MAX_FOCUS,
  MAX_RANGES,
  MAX_ISSUES,
  MAX_REFS,
  MAX_RISKS,
  MAX_TOKENS_IN,
  REASON_MAX,
  SUMMARY_MAX,
  TITLE_MAX,
  TRUNC_MARK,
} from './constants.js';

// Pure helpers for the PR brief: no I/O. The LLM is an injected port.

export const estimateTokens = (s: string): number => Math.ceil(s.length / 4);

const clamp = (s: string, max: number) => s.trim().slice(0, max);

// ---- timeouts ---------------------------------------------------------------

const TIMEOUT = Object.freeze({ timeout: true as const });
export type TimedOut = typeof TIMEOUT;
export const isTimeout = (x: unknown): x is TimedOut => x === TIMEOUT;

/** Resolves `{ timeout: true }` after `ms`; a rejection of `p` before that propagates. The timer is always cleared. */
export async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | TimedOut> {
  let timer: NodeJS.Timeout | undefined;
  p.catch(() => undefined); // a late rejection after the timeout must not be unhandled
  try {
    return await Promise.race([
      p,
      new Promise<TimedOut>((resolve) => {
        timer = setTimeout(() => resolve(TIMEOUT), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function briefModelRequest(
  model: string,
  messages: ChatMessage[],
  sessionId: string,
): StructuredRequest<BriefOutput> {
  return {
    model,
    schema: BriefOutput,
    schemaName: BRIEF_SCHEMA_NAME,
    messages,
    maxRetries: LLM_MAX_RETRIES,
    timeoutMs: LLM_ATTEMPT_TIMEOUT_MS,
    sessionId,
  };
}

/** The one model call, under a hard overall deadline (provider retries on 429/5xx would otherwise exceed it). */
export async function callBriefModel(llm: Pick<LLMProvider, 'completeStructured'>, req: StructuredRequest<BriefOutput>) {
  const res = await withTimeout(llm.completeStructured(req), LLM_DEADLINE_MS);
  if (isTimeout(res)) throw new Error(`Brief model call exceeded ${LLM_DEADLINE_MS} ms`);
  return res;
}

// ---- inputs -----------------------------------------------------------------

export interface FileRow {
  path: string;
  additions: number;
  deletions: number;
  role: ReturnType<typeof classifyFile>;
  ranges: LineRange[];
}

export type LineRange = readonly [start: number, end: number];

/**
 * Exact added/changed new-side line numbers, merged into ranges. Walks each hunk from its `+c` start
 * (' ' advances, '+' records then advances, '-' doesn't advance). A deletion not followed by an addition
 * anchors on the preceding new-side line so deletion-only files keep a target. Only numbers leave here.
 */
export function hunkRanges(patch: string | null | undefined): LineRange[] {
  const lines = new Set<number>();
  let n = 0;
  let inHunk = false;
  let pendingDel = false;
  const flush = () => {
    if (pendingDel) lines.add(Math.max(1, n - 1));
    pendingDel = false;
  };
  for (const l of (patch ?? '').split('\n')) {
    const h = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (h) {
      flush();
      n = Number(h[1]) + (h[2] === '0' ? 1 : 0); // `+c,0`: c is the line before the gap
      inHunk = true;
    } else if (!inHunk || l.startsWith('\\')) {
      continue;
    } else if (l.startsWith('+')) {
      pendingDel = false;
      lines.add(n++);
    } else if (l.startsWith('-')) {
      pendingDel = true;
    } else {
      flush();
      n++;
    }
  }
  flush();
  const out: [number, number][] = [];
  for (const x of [...lines].sort((p, q) => p - q)) {
    const last = out[out.length - 1];
    if (last && x === last[1] + 1) last[1] = x;
    else out.push([x, x]);
  }
  return out;
}

type PatchedFile = { path: string; additions: number; deletions: number; patch?: string | null };

/** path -> changed ranges, for snapping model output; files with none are absent. */
export function rangesByPath(files: PatchedFile[]): Map<string, LineRange[]> {
  const m = new Map<string, LineRange[]>();
  for (const f of files) {
    const r = hunkRanges(f.patch);
    if (r.length) m.set(f.path, r);
  }
  return m;
}

const fmtRanges = (r: LineRange[]) =>
  r
    .slice(0, MAX_RANGES)
    .map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`))
    .join(', ') + (r.length > MAX_RANGES ? ', …' : '');

/** Highest churn first, then path; capped. Only line numbers are derived from the patch; no patch text reaches the model. */
export function fileRows(files: PatchedFile[]): FileRow[] {
  return [...files]
    .sort((a, b) => b.additions + b.deletions - (a.additions + a.deletions) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .slice(0, FILE_ROWS_MAX)
    .map((f) => ({ path: f.path, additions: f.additions, deletions: f.deletions, role: classifyFile(f.path), ranges: hunkRanges(f.patch) }));
}

export type MissingReason = 'not_detected' | 'outdated';

export interface IntentLike {
  intent: string;
  inScope: string[];
  outOfScope: string[];
  riskAreas: { label: string; kind: string }[];
  headSha: string;
}

export function intentInput(row: IntentLike | undefined, headSha: string): { text: string } | { missing: MissingReason } {
  if (!row) return { missing: 'not_detected' };
  if (row.headSha !== headSha) return { missing: 'outdated' };
  const list = (title: string, items: string[]) => (items.length ? `\n${title}:\n${items.map((i) => `- ${i}`).join('\n')}` : '');
  return {
    text:
      `Intent: ${row.intent}` +
      list('In scope', row.inScope) +
      list('Out of scope', row.outOfScope) +
      list('Risk areas', row.riskAreas.map((r) => `${r.label} (${r.kind})`)),
  };
}

const blastUnavailable = (b: BlastRadius) =>
  b.degraded === true && b.reason !== undefined && (BLAST_UNAVAILABLE as readonly string[]).includes(b.reason);

/** Every file the blast radius names, unique, in order of appearance. */
const blastFiles = (b: BlastRadius): string[] => [
  ...new Set([...b.changed_symbols.map((s) => s.file), ...b.downstream.flatMap((d) => d.callers.map((c) => c.file))]),
];

export function blastInput(blast: BlastRadius): { summary: string; paths: string[] } | { missing: string } {
  if (blastUnavailable(blast)) return { missing: blast.reason! };
  return { summary: blast.summary.slice(0, BLAST_SUMMARY_MAX), paths: blastFiles(blast).slice(0, BLAST_PATHS_MAX) };
}

/** Paths the model may cite (AC-9): PR files plus the FULL blast set, independent of the prompt's 200-path cap. */
export function allowedFiles(prPaths: string[], blast?: BlastRadius): Set<string> {
  const out = new Set(prPaths);
  if (blast && !blastUnavailable(blast)) blastFiles(blast).forEach((p) => out.add(p));
  return out;
}

/** Docs of enabled agents plus enabled, non-flagged skills linked (and checked) on them; deduped, path-sorted. */
export function resolveBriefDocPaths(
  agents: { id: string; enabled: boolean; contextPaths: string[] }[],
  links: {
    agentId: string;
    enabled: boolean;
    skill: { enabled: boolean; flagged: boolean; contextPaths: string[] };
  }[],
): string[] {
  const on = new Set(agents.filter((a) => a.enabled).map((a) => a.id));
  const paths = new Set(agents.filter((a) => a.enabled).flatMap((a) => a.contextPaths));
  for (const l of links) {
    if (on.has(l.agentId) && l.enabled && l.skill.enabled && !l.skill.flagged) l.skill.contextPaths.forEach((p) => paths.add(p));
  }
  return [...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// ---- prompt -----------------------------------------------------------------

export interface BriefPromptInput {
  system: string;
  pr: { title: string; body: string; baseRef: string; headRef: string };
  issues: { ref: string; text: string }[];
  intent?: string;
  blast?: { summary: string; paths: string[] };
  files: PatchedFile[];
  docs: { path: string; content: string }[];
}

export type TruncatedSource = 'description' | 'issues' | 'files' | 'docs';

export interface BriefPrompt {
  messages: ChatMessage[];
  components: { name: string; chars: number }[];
  truncated: TruncatedSource[];
  /** Issues/docs cut to nothing: the service lists them as missing `over_budget`. */
  dropped: { input: 'issue' | 'doc'; ref: string }[];
}

interface Part {
  ref: string;
  text: string;
  cut: boolean;
}

const capPart = (ref: string, text: string, max: number): Part =>
  text.length > max ? { ref, text: text.slice(0, max) + TRUNC_MARK, cut: true } : { ref, text, cut: false };

/** Remove `excess` chars from the tail parts first; a part that would shrink to nothing is dropped. Returns the chars still owed. */
function shrink(parts: Part[], excess: number): number {
  for (let i = parts.length - 1; i >= 0 && excess > 0; i--) {
    const p = parts[i]!;
    const keep = p.text.length - excess - TRUNC_MARK.length;
    if (keep <= 0) {
      excess -= p.text.length;
      p.text = '';
    } else {
      excess = 0;
      p.text = p.text.slice(0, keep) + TRUNC_MARK;
    }
    p.cut = true;
  }
  return excess;
}

export function buildBriefPrompt(input: BriefPromptInput): BriefPrompt {
  const truncated = new Set<TruncatedSource>();
  const rows = fileRows(input.files);
  if (input.files.length > rows.length) truncated.add('files');

  const body = capPart('description', input.pr.body.trim(), BODY_MAX);
  const issues = input.issues.slice(0, MAX_ISSUES).map((i) => capPart(i.ref, i.text, ISSUE_MAX));
  if (input.issues.length > MAX_ISSUES) truncated.add('issues');
  // Per-doc cap, then the running total across docs.
  let docsLeft = DOCS_TOTAL_MAX;
  const docs = input.docs.map((d) => {
    const p = capPart(d.path, d.content, Math.min(DOC_MAX, docsLeft));
    docsLeft -= p.text.length;
    return p;
  });

  const header = `Title: ${input.pr.title}\nBranches: ${input.pr.headRef} -> ${input.pr.baseRef}`;
  const fileBlock = rows.length
    ? rows.map((r) => `${r.path} +${r.additions} -${r.deletions} [${r.role}]${r.ranges.length ? ` lines ${fmtRanges(r.ranges)}` : ''}`).join('\n')
    : '(no changed files recorded)';
  const render = () => {
    const sections: { name: string; text: string }[] = [
      { name: 'pull-request', text: wrapUntrusted('pull-request', `${header}\n\nDescription:\n${body.text || '(none)'}`) },
      ...issues.filter((p) => p.text).map((p) => ({ name: `issue ${p.ref}`, text: wrapUntrusted(`issue ${p.ref}`, p.text) })),
      ...(input.intent ? [{ name: 'intent', text: wrapUntrusted('intent', input.intent) }] : []),
      ...(input.blast
        ? [{ name: 'blast-radius', text: wrapUntrusted('blast-radius', `${input.blast.summary}\n\nFiles:\n${input.blast.paths.join('\n')}`) }]
        : []),
      { name: 'changed-files', text: wrapUntrusted('changed-files', fileBlock) },
      ...docs.filter((p) => p.text).map((p) => ({ name: `doc ${p.ref}`, text: wrapUntrusted(`doc ${p.ref}`, p.text) })),
    ];
    return sections;
  };

  // Budget cut order (NFR-1): docs, then issues, then description.
  const total = () => estimateTokens(input.system) + estimateTokens(render().map((s) => s.text).join('\n\n'));
  for (const group of [docs, issues, [body]]) {
    const over = (total() - MAX_TOKENS_IN) * 4;
    if (over > 0) shrink(group, over);
  }

  if (docs.some((p) => p.cut)) truncated.add('docs');
  if (issues.some((p) => p.cut)) truncated.add('issues');
  if (body.cut) truncated.add('description');

  const sections = render();
  const order: TruncatedSource[] = ['description', 'issues', 'files', 'docs'];
  return {
    messages: [
      { role: 'system', content: input.system },
      { role: 'user', content: sections.map((s) => s.text).join('\n\n') },
    ],
    components: [{ name: 'system', chars: input.system.length }, ...sections.map((s) => ({ name: s.name, chars: s.text.length }))],
    truncated: order.filter((k) => truncated.has(k)),
    dropped: [
      ...issues.filter((p) => !p.text).map((p) => ({ input: 'issue' as const, ref: p.ref })),
      ...docs.filter((p) => !p.text).map((p) => ({ input: 'doc' as const, ref: p.ref })),
    ],
  };
}

// ---- output filter ----------------------------------------------------------

/** Split `path[:line[-end]]`; leading `./` is trimmed. Absolute paths and case are left alone. */
export function normalizeRef(ref: string): { path: string; line?: number } {
  const t = ref.trim().replace(/^\.\//, '');
  const m = /^(.*?):(\d+)(?:-\d+)?$/.exec(t);
  return m ? { path: m[1]!, line: Number(m[2]) } : { path: t };
}

/** Nearest changed line to `line` (inside a range: unchanged; ties go to the lower line). */
export function snapLine(line: number, ranges: readonly LineRange[] | undefined): number {
  if (!ranges?.length) return line;
  let best = line;
  let dist = Infinity;
  for (const [a, b] of ranges) {
    const c = Math.min(Math.max(line, a), b);
    const d = Math.abs(c - line);
    if (d < dist || (d === dist && c < best)) [best, dist] = [c, d];
  }
  return best;
}

/** Keep `path`, `path:line`, `path:start-end` format; rewrite only when a line falls outside the ranges. */
function snapRef(ref: string, ranges: Map<string, LineRange[]>): string {
  const t = ref.trim().replace(/^\.\//, '');
  const m = /^(.*?):(\d+)(?:-(\d+))?$/.exec(t);
  const r = m && ranges.get(m[1]!);
  if (!m || !r) return ref;
  const s = snapLine(Number(m[2]), r);
  const e = m[3] === undefined ? undefined : Math.max(s, snapLine(Number(m[3]), r));
  if (s === Number(m[2]) && (e === undefined || e === Number(m[3]))) return ref;
  return e === undefined || e === s ? `${m[1]}:${s}` : `${m[1]}:${s}-${e}`;
}

export interface FilteredBrief {
  summary: string;
  risks: { kind: string; title: string; explanation: string; severity: 'high' | 'medium' | 'low'; file_refs: string[] }[];
  review_focus: { file: string; line: number; reason: string }[];
  droppedRisks: number;
  droppedFocus: number;
}

/** Keep only refs/items naming an allowed file (AC-10), clamp lengths (M4), cap counts keeping the model's order (AC-12). */
export function filterOutput(out: BriefOutput, allowed: Set<string>, ranges: Map<string, LineRange[]> = new Map()): FilteredBrief {
  let droppedRisks = 0;
  const risks: FilteredBrief['risks'] = [];
  for (const r of out.risks) {
    const refs = r.file_refs
      .filter((f) => allowed.has(normalizeRef(f).path))
      .slice(0, MAX_REFS)
      .map((f) => snapRef(f, ranges));
    if (refs.length === 0) {
      droppedRisks++;
      continue;
    }
    risks.push({
      kind: r.kind,
      title: clamp(r.title, TITLE_MAX),
      explanation: clamp(r.explanation, EXPLANATION_MAX),
      severity: r.severity,
      file_refs: refs,
    });
  }
  let droppedFocus = 0;
  const review_focus: FilteredBrief['review_focus'] = [];
  for (const f of out.review_focus) {
    const file = normalizeRef(f.file).path;
    if (!allowed.has(file)) {
      droppedFocus++;
      continue;
    }
    review_focus.push({ file, line: snapLine(f.line, ranges.get(file)), reason: clamp(f.reason, REASON_MAX) });
  }
  return {
    summary: clamp(out.summary, SUMMARY_MAX),
    risks: risks.slice(0, MAX_RISKS),
    review_focus: review_focus.slice(0, MAX_FOCUS),
    droppedRisks,
    droppedFocus,
  };
}

/** Flat model risks -> the stored `Risks` wrapper. */
export function toStored(
  f: FilteredBrief,
  meta: Pick<PrBriefStored, 'head_sha' | 'generated_at' | 'provider' | 'model' | 'missing'>,
): PrBriefStored {
  return { summary: f.summary, risks: { risks: f.risks }, review_focus: f.review_focus, ...meta };
}
