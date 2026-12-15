/** Pure onboarding logic: no I/O. Repo-derived text only ever leaves via `wrapUntrusted`. */
import { z } from 'zod';
import type { OnboardingFile, OnboardingSection, OnboardingSectionKind } from '@devdigest/shared';
import { wrapUntrusted } from '../../platform/prompt.js';
import {
  ARG_RE,
  CAPS,
  KNOWN_FRAMEWORKS,
  LOCKFILES,
  NEEDS_LLM,
  NO_RUN_SCRIPTS,
  PACKAGE_MANAGERS,
  SCRIPT_CMD_MAX,
  SCRIPT_NAME_RE,
  SECTION_KINDS,
  SECTION_TITLES,
  WALK_MAX_ENTRIES,
  type GraphInfo,
  type OnboardingFacts,
  type PackageFacts,
  type PackageManager,
} from './constants.js';

const estimateTokens = (chars: number): number => Math.ceil(chars / 4);

/** Extension → count, count desc then ext asc; files without an extension are skipped (A9). */
export function extensionCounts(paths: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of paths) {
    const base = p.slice(p.lastIndexOf('/') + 1);
    const i = base.lastIndexOf('.');
    if (i <= 0) continue;
    const ext = base.slice(i);
    counts.set(ext, (counts.get(ext) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
}

/** Top-level directories with their file counts, by name. Root files are not listed. */
export function topLevelStructure(paths: string[]): { dir: string; files: number }[] {
  const counts = new Map<string, number>();
  for (const p of paths) {
    const i = p.indexOf('/');
    if (i > 0) counts.set(p.slice(0, i), (counts.get(p.slice(0, i)) ?? 0) + 1);
  }
  return [...counts]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([dir, files]) => ({ dir, files }));
}

const PackageJson = z.object({
  scripts: z.record(z.string(), z.string()).optional(),
  dependencies: z.record(z.string(), z.unknown()).optional(),
  devDependencies: z.record(z.string(), z.unknown()).optional(),
});

/** Untrusted file text → scripts + dependency names; `null` on malformed JSON or wrong shape (FM2). */
export function parsePackageJson(
  text: string,
): { scripts: { name: string; cmd: string }[]; deps: string[] } | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = PackageJson.safeParse(raw);
  if (!parsed.success) return null;
  const { scripts = {}, dependencies = {}, devDependencies = {} } = parsed.data;
  return {
    // Names that fail SCRIPT_NAME_RE are never offered to the LLM or the skeleton (F5).
    scripts: Object.entries(scripts)
      .filter(([name]) => SCRIPT_NAME_RE.test(name))
      .map(([name, cmd]) => ({ name, cmd: cmd.slice(0, SCRIPT_CMD_MAX) })),
    deps: [...Object.keys(dependencies), ...Object.keys(devDependencies)],
  };
}

export function detectFrameworks(deps: string[]): string[] {
  const set = new Set(deps);
  return KNOWN_FRAMEWORKS.filter((f) => set.has(f));
}

/** Nearest lockfile in the package dir, else the root's, else npm (A8). `dir` '' = root. */
export function pmFor(dir: string, files: ReadonlySet<string>): PackageManager {
  for (const d of dir ? [dir, ''] : ['']) {
    for (const [lock, pm] of LOCKFILES) {
      if (files.has(d ? `${d}/${lock}` : lock)) return pm;
    }
  }
  return 'npm';
}

/** Chains → one path list, first occurrence wins, capped. */
export function flattenChains(chains: string[][], cap: number = CAPS.critical): string[] {
  return [...new Set(chains.flat())].slice(0, cap);
}

/** Ordered paths + their percentile/importer stats → the deterministic reading list. */
export function buildReadingPath(
  paths: string[],
  ranks: { path: string; percentile: number }[],
  stats: { path: string; hotness: number; importers: number }[],
): OnboardingFile[] {
  const pct = new Map(ranks.map((r) => [r.path, r.percentile]));
  const imp = new Map(stats.map((s) => [s.path, s.importers]));
  return paths.slice(0, CAPS.reading).map((path) => ({
    path,
    note: null,
    percentile: pct.get(path) ?? null,
    importers: imp.get(path) ?? null,
  }));
}

/** AC-18: hotness is "available" when at least one reading-path file has a non-zero value. */
export const hotnessAvailable = (stats: { hotness: number }[]): boolean =>
  stats.some((s) => s.hotness > 0);

export function capList<T>(items: T[], cap: number): { items: T[]; total: number; truncated: boolean } {
  return { items: items.slice(0, cap), total: items.length, truncated: items.length > cap };
}

const marker = (total: number): string => `truncated: ${total} total`;

/** The numbered kinds + titles that fill `{{sections}}` in the system prompt. */
export const sectionsList = (): string =>
  SECTION_KINDS.map((k, i) => `${i + 1}. \`${k}\` — ${SECTION_TITLES[k]}`).join('\n');

const dirLabel = (dir: string): string => (dir ? `${dir}/` : './');

/** `<dir>/: <pm> run <script>` (root = `./`), capped to CAPS.scripts overall. */
function runCommands(packages: PackageFacts[]): string[] {
  return packages
    .flatMap((p) => p.scripts.map((s) => `${dirLabel(p.dir)}: ${p.pm} run ${s.name}`))
    .slice(0, CAPS.scripts);
}

function renderFacts(f: OnboardingFacts, readme: string | null, structure: OnboardingFacts['structure']): string {
  const blocks: string[] = [];
  const stack = [
    `languages: ${f.extCounts.slice(0, 10).map(([e, n]) => `${e}=${n}`).join(', ') || 'none'}`,
    `frameworks: ${f.frameworks.join(', ') || 'none'}`,
  ].join('\n');
  blocks.push(`## Stack\n${wrapUntrusted('stack', stack)}`);

  const st = capList(structure, CAPS.structure);
  const structLines = st.items.map((s) => `${s.dir}/ (${s.files} files)`);
  if (st.truncated || structure.length < f.structure.length) {
    structLines.push(marker(f.structure.length));
  }
  if (f.walkTruncated) structLines.push(`structure truncated: walk capped at ${WALK_MAX_ENTRIES.toLocaleString('en-US')} files`);
  blocks.push(`## Top-level structure\n${wrapUntrusted('structure', structLines.join('\n') || 'none')}`);

  const scriptLines = f.packages.flatMap((p) =>
    p.scripts.map((s) => `${dirLabel(p.dir)}: ${p.pm} run ${s.name} -> ${s.cmd}`),
  );
  const sc = capList(scriptLines, CAPS.scripts);
  const runLines = [
    ...sc.items,
    ...(sc.truncated ? [marker(sc.total)] : []),
    `compose files: ${f.compose.join(', ') || 'none'}`,
    `.env.example: ${f.hasEnvExample ? 'present' : 'absent'}`,
    `README files: ${f.readmes.join(', ') || 'none'}`,
  ];
  blocks.push(`## Run scripts\n${wrapUntrusted('scripts', runLines.join('\n'))}`);

  const rt = capList(f.routes.map((r) => `${r.endpoint} (${r.file})`), CAPS.routes);
  blocks.push(
    `## Routes\n${wrapUntrusted('routes', [...rt.items, ...(rt.truncated ? [marker(rt.total)] : [])].join('\n') || 'none')}`,
  );

  if (readme) {
    blocks.push(`## README\n${wrapUntrusted('readme', readme)}`);
  }

  const rp = f.readingPath.slice(0, CAPS.reading).map((r) => `${r.path} (top ${r.percentile === null ? '?' : 100 - r.percentile}%, imported by ${r.importers ?? '?'})`);
  blocks.push(`## Reading path\n${wrapUntrusted('reading_path', rp.join('\n') || 'unavailable')}`);
  const cp = f.criticalPaths.slice(0, CAPS.critical);
  blocks.push(`## Critical paths\n${wrapUntrusted('critical_paths', cp.join('\n') || 'unavailable')}`);
  return blocks.join('\n\n');
}

/**
 * Facts → user prompt. Every repo-derived block uses a fixed label (F6) and goes through
 * `wrapUntrusted`. Guard (A10): trim the README first, then structure entries, then routes, until ≤ budget.
 */
export function buildFactsPrompt(facts: OnboardingFacts): string {
  let readme = facts.readme;
  let structure = facts.structure.slice(0, CAPS.structure);
  let routes = facts.routes;
  let out = renderFacts({ ...facts, routes }, readme, structure);
  while (estimateTokens(out.length) > CAPS.promptTokens) {
    if (readme) readme = readme.length > 200 ? readme.slice(0, Math.floor(readme.length / 2)) : null;
    else if (structure.length > 0) structure = structure.slice(0, Math.floor(structure.length / 2));
    else if (routes.length > 0) routes = routes.slice(0, Math.floor(routes.length / 2));
    else break;
    out = renderFacts({ ...facts, routes }, readme, structure);
  }
  return out;
}

const graphSection = (
  kind: 'critical_paths' | 'reading_path',
  files: OnboardingFile[],
  graph: GraphInfo,
): OnboardingSection => ({
  kind,
  title: SECTION_TITLES[kind],
  body: graph.usable
    ? kind === 'critical_paths'
      ? 'Files on the longest import chains.'
      : 'Most central files first.'
    : `Index unavailable: ${graph.reason ?? 'no_data'}`,
  diagram: null,
  links: [],
  files: graph.usable ? files : [],
  commands: [],
  unavailable: graph.usable ? null : (graph.reason ?? 'no_data'),
});

/** True when the checkout has any package script or compose file (AC-39). */
export const hasRunFacts = (f: Pick<OnboardingFacts, 'packages' | 'compose'>): boolean =>
  f.compose.length > 0 || f.packages.some((p) => p.scripts.length > 0);

/** All five sections from facts only (AC-38). */
/** Repo-derived path text goes into code spans: drop chars that can close the span or form links. */
const inert = (x: string): string => x.replace(/[`\[\]()<>\r\n]/g, '');

export function buildSkeleton(facts: OnboardingFacts, graph: GraphInfo): OnboardingSection[] {
  const base = (kind: OnboardingSectionKind, body: string): OnboardingSection => ({
    kind,
    title: SECTION_TITLES[kind],
    body,
    diagram: null,
    links: [],
    files: [],
    commands: [],
    unavailable: null,
  });

  const stackLines = [
    `**Languages:** ${facts.extCounts.slice(0, 10).map(([e, n]) => `\`${inert(e)}\` ${n}`).join(', ') || 'none detected'}`,
    `**Frameworks:** ${facts.frameworks.join(', ') || 'none detected'}`,
  ];
  const structLines = capList(facts.structure, CAPS.structure).items.map((s) => `- \`${inert(s.dir)}/\` — ${s.files} files`);
  const architecture = base('architecture', [...stackLines, '', '**Top-level structure**', ...structLines].join('\n'));

  const run = hasRunFacts(facts);
  const localRun = base('local_run', NO_RUN_SCRIPTS);
  if (run) {
    const extras = [
      ...facts.compose.map((c) => `- Compose file: \`${inert(c)}\``),
      ...(facts.hasEnvExample ? ['- `.env.example` present'] : []),
    ];
    localRun.commands = runCommands(facts.packages);
    localRun.body = ['Run scripts collected from the checkout.', ...extras].join('\n');
  }

  return [
    architecture,
    graphSection('critical_paths', facts.criticalPaths.slice(0, CAPS.critical).map((path) => ({ path, note: null, percentile: null, importers: null })), graph),
    localRun,
    graphSection('reading_path', facts.readingPath, graph),
    base('first_tasks', NEEDS_LLM),
  ];
}

/**
 * Keep only commands of shape `[cd <dir> &&] <pm> [run] <script> [args…]` (F5) and return them in
 * canonical `[cd <dir> && ]<pm> run <script> [args]` form, so a PM built-in (`pnpm dlx x`) can never
 * be emitted (AC-36). Tokenised on single spaces and compared against Sets — no dynamic RegExp.
 * `scriptsByDir` key '' = root.
 */
export function filterCommands(
  commands: string[],
  scriptsByDir: ReadonlyMap<string, ReadonlySet<string>>,
): string[] {
  const out: string[] = [];
  for (const cmd of commands) {
    const t = cmd.split(' ');
    if (t.some((x) => x === '')) continue;
    let dir = '';
    let prefix = '';
    if (t[0] === 'cd') {
      dir = t[1] ?? '';
      if (!dir || !scriptsByDir.has(dir) || !ARG_RE.test(dir) || t[2] !== '&&') continue;
      prefix = `cd ${dir} && `;
      t.splice(0, 3);
    }
    const pm = t.shift() ?? '';
    if (!PACKAGE_MANAGERS.has(pm)) continue;
    if (t[0] === 'run') t.shift();
    const script = t.shift();
    if (!script || !SCRIPT_NAME_RE.test(script) || !scriptsByDir.get(dir)?.has(script)) continue;
    if (!t.every((a) => ARG_RE.test(a))) continue;
    out.push(`${prefix}${pm} run ${[script, ...t].join(' ')}`);
  }
  return out;
}

const ABSOLUTE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * Markdown links/images in an LLM body (F8 scope): inline links/images whose target is not a
 * file in `fileSet` become plain text; link reference definitions are stripped.
 */
export function filterBodyLinks(body: string, fileSet: ReadonlySet<string>): string {
  const keep = (target: string): boolean => {
    if (!target || ABSOLUTE_RE.test(target)) return false;
    const path = (target.split('#')[0] ?? '').replace(/^\.\//, '');
    return fileSet.has(path);
  };
  // link text: any chars incl. newlines, one level of nested [..]
  const text = String.raw`((?:[^\[\]]|\[[^\[\]]*\])*)`;
  return body
    .replace(/^\s{0,3}\[[^\]]*\]:\s*\S+[^\n]*$/gm, '') // reference definitions (URL may be on the next line)
    .replace(/<(?:[a-z][a-z0-9+.-]*:|\/\/)[^\s>]*>/gi, '') // absolute autolinks
    .replace(new RegExp(String.raw`!\[${text}\]\(\s*<?([^)\s>]*)[^)]*\)`, 'g'), (m, alt: string, url: string) => (keep(url) ? m : alt))
    .replace(new RegExp(String.raw`(?<!!)\[${text}\]\(\s*<?([^)\s>]*)[^)]*\)`, 'g'), (m, t: string, url: string) => (keep(url) ? m : t))
    // backstop for any shape the above missed: no `](target)` survives unless the target is a known file
    .replace(/\]\s*\(\s*<?([^)\s>]*)[^)]*\)/g, (m, url: string) => (keep(url) ? m : ']'));
}
