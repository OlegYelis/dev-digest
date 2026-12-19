#!/usr/bin/env node
// pr-self-review engine: collect local changes, route them to review skills, record the verdict.
//   self-review.mjs collect [--only fe|be] [--skill <name>]
//       prints the review plan as JSON and stores it in <git-dir>/pr-self-review/pending.json
//   self-review.mjs record  < {"critical":[{skill,file,line,rule}], "warning":n, "suggestion":n}
//       re-hashes the diff, adds failed deterministic checks, writes <git-dir>/pr-self-review/last.json
import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SKILLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ONION_CHECK = path.join(SKILLS_DIR, 'onion-architecture/scripts/check.sh');

// ---------- routing (pure) ----------

const TEST = /\.test\.tsx?$/;
const CLIENT_UI_KIT = /^client\/src\/vendor\/ui\//;

// side: fe | be | shared. Order = order in the report.
export const ROUTES = [
  { skill: 'frontend-ui-architecture', side: 'fe', include: [/^client\/src\/(?!vendor\/).*\.tsx?$/] },
  { skill: 'react-best-practices', side: 'fe', include: [/^client\/src\/(?!vendor\/).*\.tsx$/], exclude: [TEST] },
  {
    skill: 'next-best-practices', side: 'fe',
    include: [/^client\/src\/app\/(.*\/)?(page|layout|loading|error|not-found|template|default|route)\.tsx?$/, /^client\/next\.config\.m?js$/],
  },
  { skill: 'react-testing-library', side: 'fe', include: [/^client\/.*\.test\.tsx?$/, /^client\/src\/test\//, /^client\/vitest\.config\.ts$/] },

  { skill: 'onion-architecture', side: 'be', include: [/^server\/src\/.*\.ts$/, /^reviewer-core\/src\/.*\.ts$/] },
  {
    skill: 'fastify-best-practices', side: 'be',
    include: [/^server\/src\/modules\/[^/]+\/routes\.ts$/, /^server\/src\/modules\/(_shared\/.*|index)\.ts$/, /^server\/src\/(app|server)\.ts$/],
  },
  {
    skill: 'drizzle-orm-patterns', side: 'be',
    include: [/^server\/src\/db\/.*\.ts$/, /^server\/src\/modules\/[^/]+\/(repository\.ts|repository\/.*\.ts)$/],
  },
  { skill: 'postgresql-table-design', side: 'be', include: [/^server\/src\/db\/schema(\.ts|\/.*\.ts)$/] },

  {
    skill: 'security', side: 'shared',
    include: [/^(server|client|reviewer-core)\/src\/.*\.tsx?$/, /(^|\/)package\.json$/, /(^|\/)\.env\.example$/],
    exclude: [TEST, CLIENT_UI_KIT],
  },
  { skill: 'typescript-expert', side: 'shared', include: [/^(server|client|reviewer-core|e2e)\/.*\.(tsx?|mts|cts)$/, /(^|\/)tsconfig[^/]*\.json$/], exclude: [CLIENT_UI_KIT] },
  { skill: 'zod', side: 'shared', include: [/\/vendor\/shared\/contracts\//], contentMatch: /from\s+['"]zod['"]/ },
];

// Skills that exist in .claude/skills but do not review code.
export const EXCLUDED_SKILLS = ['mermaid-diagram', 'engineering-insights', 'pr-self-review', 'sdd'];

// Never routed and not reported as "unrouted": docs, generated or runtime files.
const IGNORE = [/\.md$/, /^server\/clones\//, /^server\/src\/db\/migrations\//, /(^|\/)(pnpm-lock\.yaml|package-lock\.json)$/, /\.tsbuildinfo$/, /(^|\/)node_modules\//];

const SIDE_PREFIX = { fe: /^client\//, be: /^(server|reviewer-core)\// };

export function routeFiles(files, { readFile = () => '', only, skill } = {}) {
  const buckets = {};
  const unroutedFiles = [];
  const scoped = files.filter((f) => !IGNORE.some((re) => re.test(f)) && (!only || SIDE_PREFIX[only].test(f)));
  for (const file of scoped) {
    let routed = false;
    for (const r of ROUTES) {
      if (skill && r.skill !== skill) continue;
      const byPath = r.include.some((re) => re.test(file));
      const byContent = !byPath && r.contentMatch && /\.tsx?$/.test(file) && r.contentMatch.test(readFile(file));
      if ((byPath || byContent) && !(r.exclude ?? []).some((re) => re.test(file))) {
        (buckets[r.skill] ??= { side: r.side, files: [] }).files.push(file);
        routed = true;
      }
    }
    if (!routed && !skill) unroutedFiles.push(file);
  }
  return { buckets, unroutedFiles };
}

// Split a skill's files so one reviewer agent never gets more than maxFiles / maxLines of diff.
export function chunk(files, linesOf, { maxFiles = 15, maxLines = 1500 } = {}) {
  const chunks = [];
  let cur = [];
  let lines = 0;
  for (const f of files) {
    const n = linesOf(f) ?? 0;
    if (cur.length && (cur.length >= maxFiles || lines + n > maxLines)) {
      chunks.push(cur);
      cur = [];
      lines = 0;
    }
    cur.push(f);
    lines += n;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

export function unroutedSkills(skillDirs) {
  const known = new Set([...ROUTES.map((r) => r.skill), ...EXCLUDED_SKILLS]);
  return skillDirs.filter((d) => !known.has(d));
}

// A contract change must land in both vendored copies of @devdigest/shared.
export function vendorDrift(files) {
  const changed = new Set(files);
  const issues = [];
  for (const f of files) {
    const m = f.match(/^(server|client)\/src\/vendor\/shared\/(.+)$/);
    if (!m) continue;
    const twin = `${m[1] === 'server' ? 'client' : 'server'}/src/vendor/shared/${m[2]}`;
    if (!changed.has(twin)) issues.push(`${f} changed but ${twin} did not`);
  }
  return issues;
}

export function secretFiles(files) {
  return files.filter((f) => /(^|\/)\.env(\.(?!example$)[^/]+)?$/.test(f) || /\.(pem|key|p12)$/.test(f));
}

const BASH_GITHUB_WRITE = [/\bgh\s+pr\s+(create|merge)\b/, /\bgit(\s+-[cC]\s+\S+)*\s+push\b/];
const MCP_GITHUB_WRITE = /^mcp__.*github.*__(create_pull_request|merge_pull_request|push_files|create_or_update_file)$/i;

export function isGithubWrite(toolName, toolInput = {}) {
  if (toolName === 'Bash') return BASH_GITHUB_WRITE.some((re) => re.test(String(toolInput.command ?? '')));
  return MCP_GITHUB_WRITE.test(String(toolName ?? ''));
}

// ---------- git (side effects) ----------

const run = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
const split0 = (s) => s.split('\0').filter(Boolean);

export function repo() {
  const root = run(['rev-parse', '--show-toplevel']).trim();
  const gitDir = path.resolve(root, run(['rev-parse', '--git-dir'], root).trim());
  return { root, stateDir: path.join(gitDir, 'pr-self-review') };
}

export function mergeBase(root) {
  for (const ref of [process.env.PR_SELF_REVIEW_BASE, 'origin/main', 'main'].filter(Boolean)) {
    try {
      return run(['merge-base', 'HEAD', ref], root).trim();
    } catch {
      // try the next ref
    }
  }
  throw new Error('pr-self-review: no merge base with origin/main or main (set PR_SELF_REVIEW_BASE)');
}

// Working tree vs merge-base: committed + staged + unstaged, plus untracked files.
export function changedFiles(root, base) {
  const tracked = split0(run(['diff', '--name-only', '--no-renames', '-z', base], root));
  const untracked = split0(run(['ls-files', '--others', '--exclude-standard', '-z'], root));
  return { tracked, untracked, all: [...new Set([...tracked, ...untracked])].sort() };
}

// Stable across `git commit` (content diff is the same), changes on any edit.
export function diffHash(root, base) {
  const h = crypto.createHash('sha256').update(run(['diff', '--binary', '--no-renames', base], root));
  for (const f of changedFiles(root, base).untracked) {
    h.update(`\0${f}\0`);
    const abs = path.join(root, f);
    if (fs.statSync(abs, { throwIfNoEntry: false })?.isFile()) h.update(fs.readFileSync(abs));
  }
  return h.digest('hex');
}

function lineCounts(root, base, untracked) {
  const counts = {};
  for (const line of run(['diff', '--numstat', '--no-renames', base], root).split('\n').filter(Boolean)) {
    const [add, del, file] = line.split('\t');
    counts[file] = (Number(add) || 0) + (Number(del) || 0);
  }
  for (const f of untracked) {
    const abs = path.join(root, f);
    counts[f] = fs.statSync(abs, { throwIfNoEntry: false })?.isFile() ? fs.readFileSync(abs, 'utf8').split('\n').length : 0;
  }
  return counts;
}

function onionCheck() {
  const r = spawnSync('bash', [ONION_CHECK], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const tail = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-40).join('\n');
  if (r.error || r.status === 127) return { name: 'onion-architecture/check.sh', status: 'skipped', details: r.error?.message ?? tail };
  return { name: 'onion-architecture/check.sh', status: r.status === 0 ? 'ok' : 'fail', details: tail };
}

// ---------- commands ----------

function collect(argv) {
  const only = argv.includes('--only') ? argv[argv.indexOf('--only') + 1] : undefined;
  const skill = argv.includes('--skill') ? argv[argv.indexOf('--skill') + 1] : undefined;
  if (only && !SIDE_PREFIX[only]) throw new Error('--only must be fe or be');
  if (skill && !ROUTES.some((r) => r.skill === skill)) throw new Error(`--skill ${skill}: not a review skill`);

  const { root, stateDir } = repo();
  const base = mergeBase(root);
  const { untracked, all } = changedFiles(root, base);
  const present = all.filter((f) => fs.existsSync(path.join(root, f))); // deleted files: nothing to review
  const readFile = (f) => fs.readFileSync(path.join(root, f), 'utf8');
  const { buckets, unroutedFiles } = routeFiles(present, { readFile, only, skill });
  const counts = lineCounts(root, base, untracked);
  for (const b of Object.values(buckets)) b.chunks = chunk(b.files, (f) => counts[f]);

  const checks = [];
  const drift = vendorDrift(all);
  checks.push({ name: 'vendored-shared-drift', status: drift.length ? 'fail' : 'ok', details: drift.join('\n') });
  const secrets = secretFiles(all);
  checks.push({ name: 'secret-files', status: secrets.length ? 'fail' : 'ok', details: secrets.join('\n') });
  if (present.some((f) => SIDE_PREFIX.be.test(f)) && (!only || only === 'be')) checks.push(onionCheck());

  const skillDirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  const plan = {
    base,
    diffHash: diffHash(root, base),
    partial: Boolean(only || skill),
    changedFiles: all.length,
    buckets,
    unroutedFiles,
    unroutedSkills: unroutedSkills(skillDirs),
    checks,
  };
  fs.mkdirSync(stateDir, { recursive: true });
  fs.writeFileSync(path.join(stateDir, 'pending.json'), JSON.stringify(plan, null, 2));
  console.log(JSON.stringify(plan, null, 2));
}

async function record() {
  const { root, stateDir } = repo();
  const pendingPath = path.join(stateDir, 'pending.json');
  if (!fs.existsSync(pendingPath)) throw new Error('no pending review: run `collect` first');
  const pending = JSON.parse(fs.readFileSync(pendingPath, 'utf8'));
  if (diffHash(root, pending.base) !== pending.diffHash) {
    throw new Error('the diff changed during the review: run the review again (collect → agents → record)');
  }

  let raw = '';
  for await (const c of process.stdin) raw += c;
  const input = JSON.parse(raw || '{}');
  const critical = [
    ...(input.critical ?? []),
    ...pending.checks.filter((c) => c.status === 'fail').map((c) => ({ skill: 'deterministic', file: '-', rule: c.name, details: c.details })),
  ];
  const verdict = pending.partial ? 'PARTIAL' : critical.length ? 'FAIL' : 'PASS';
  const last = {
    verdict,
    diffHash: pending.diffHash,
    base: pending.base,
    critical,
    warning: input.warning ?? 0,
    suggestion: input.suggestion ?? 0,
    at: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(stateDir, 'last.json'), JSON.stringify(last, null, 2));
  console.log(`pr-self-review: ${verdict} — ${critical.length} critical, ${last.warning} warning, ${last.suggestion} suggestion`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [cmd, ...rest] = process.argv.slice(2);
  const commands = { collect: () => collect(rest), record };
  if (!commands[cmd]) {
    console.error('usage: self-review.mjs collect [--only fe|be] [--skill <name>] | record < findings.json');
    process.exit(64);
  }
  Promise.resolve(commands[cmd]()).catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
