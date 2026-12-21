# test-gate

PreToolUse hook that runs the eval tests before a real `git push` and blocks the push when they fail.

## Usage
Registered in `.claude/settings.json` (Bash matcher, timeout 150 s). Test it: `node --test .claude/hooks/test-gate/test-gate.test.mjs`.

## Design
- Reads the hook JSON from stdin; exit 0 = allow, exit 2 + stderr = deny. Malformed input denies (fail closed).
- `isPushCommand` strips heredoc bodies and quoted strings, splits on `;`, `&&`, `||`, `|`, newlines, `$(`, backticks, and matches `git [-C x|-c k=v]* push`. A mention of the words in text does not trigger it.
- Runs a fixed argv with `spawnSync`, `shell:false`, cwd `server/`, 120 s timeout. POSIX: `pnpm verify:l06`. win32: `node server/node_modules/vitest/vitest.mjs run eval-`.
- **Keep in sync:** the `eval-` filter exists in `server/package.json` (`verify:l06`) and in `resolveCommand`.
- The deny message has the command, exit code or timeout, and the last 20 output lines with `sk-…`, `ghp_…`, `github_pat_…` and `*_KEY=…` / `*_TOKEN=…` / `*_SECRET=…` masked.

## Caught in practice
