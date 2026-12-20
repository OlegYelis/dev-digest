// PreToolUse gate: before a real `git push`, runs the eval tests (`pnpm verify:l06`); blocks (exit 2) on failure.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TIMEOUT_MS = 120_000;
const PUSH = /^git(\s+(-C\s+\S+|-c\s+\S+))*\s+push(\s|\)|$)/;

// Drop heredoc bodies and quoted strings so a mention of the words in text is not a push.
function strip(cmd) {
  let s = cmd.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2\s*(?=\n|$)/g, ' ');
  s = s.replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, ' ');
  return s;
}

export function isPushCommand(cmd) {
  return strip(String(cmd ?? ''))
    .split(/;|&&|\|\||\||\n|\$\(|`/)
    .some((seg) => PUSH.test(seg.trim()));
}

// Keep the win32 argv in sync with the `verify:l06` script in server/package.json.
export function resolveCommand(platform, serverDir) {
  if (platform === 'win32') {
    return { command: process.execPath, args: [path.join(serverDir, 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'eval-'] };
  }
  return { command: 'pnpm', args: ['verify:l06'] };
}

const mask = (s) =>
  s
    .replace(/sk-[A-Za-z0-9_-]{4,}/g, 'sk-***')
    .replace(/gh[ps]_[A-Za-z0-9]{4,}/g, 'ghp_***')
    .replace(/github_pat_[A-Za-z0-9_]+/g, 'github_pat_***')
    .replace(/(\w*_(?:KEY|TOKEN|SECRET)\s*[=:]\s*)\S+/g, '$1***');

const tail = (out) => mask(out).split('\n').filter(Boolean).slice(-20).join('\n');

// Returns { allow: true } or { allow: false, message }.
export function runGate(input, { command, args, cwd, timeoutMs = TIMEOUT_MS }) {
  if (!input || typeof input !== 'object') return { allow: false, message: 'cannot read hook input' };
  if (input.tool_name !== 'Bash' || !isPushCommand(input.tool_input?.command)) return { allow: true };
  if (!fs.existsSync(cwd)) return { allow: false, message: `cannot run ${command}: directory not found (${cwd})` };
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', shell: false, timeout: timeoutMs, maxBuffer: 1 << 24 });
  const out = tail(`${r.stdout ?? ''}\n${r.stderr ?? ''}`);
  if (r.error) {
    const cause = r.error.code === 'ETIMEDOUT' ? `timeout after ${timeoutMs} ms` : `${r.error.code ?? 'error'}: ${r.error.message}`;
    return { allow: false, message: `${command} ${cause}\n${out}` };
  }
  if (r.status !== 0) return { allow: false, message: `${command} exit code ${r.status}\n${out}` };
  return { allow: true };
}

function main() {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c)).on('end', () => {
    let input = null;
    try {
      input = JSON.parse(raw);
    } catch {
      /* fail closed in runGate */
    }
    const serverDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'server');
    const res = runGate(input, { ...resolveCommand(process.platform, serverDir), cwd: serverDir, timeoutMs: TIMEOUT_MS });
    if (res.allow) process.exit(0);
    console.error(`test-gate: push blocked. ${res.message}`);
    process.exit(2);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
