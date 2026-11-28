// PreToolUse gate: blocks (exit 2) `git push`, `gh pr create|merge` and GitHub MCP writes
// unless /pr-self-review recorded a full PASS for exactly the current diff.
import fs from 'node:fs';
import path from 'node:path';
import { changedFiles, diffHash, isGithubWrite, mergeBase, repo } from './self-review.mjs';

const block = (msg) => {
  console.error(`pr-self-review gate: ${msg}`);
  process.exit(2);
};

let raw = '';
process.stdin.on('data', (c) => (raw += c)).on('end', () => {
  const { tool_name, tool_input } = JSON.parse(raw || '{}');
  if (!isGithubWrite(tool_name, tool_input)) process.exit(0);

  let root, stateDir, base;
  try {
    ({ root, stateDir } = repo());
    base = mergeBase(root);
  } catch (e) {
    block(`cannot compute the diff (${e.message}). Fix git state or set PR_SELF_REVIEW_BASE.`);
  }
  if (changedFiles(root, base).all.length === 0) process.exit(0); // nothing to review

  const lastPath = path.join(stateDir, 'last.json');
  const last = fs.existsSync(lastPath) ? JSON.parse(fs.readFileSync(lastPath, 'utf8')) : null;
  const run = 'Run /pr-self-review first (full run, no --only/--skill).';
  if (!last) block(`no self-review recorded for these changes. ${run}`);
  if (last.diffHash !== diffHash(root, base)) block(`the changes were edited after the last self-review. ${run}`);
  if (last.verdict === 'PARTIAL') block(`the last self-review was partial. ${run}`);
  if (last.verdict !== 'PASS') {
    const list = last.critical.map((c) => `- [${c.skill}] ${c.file}${c.line ? `:${c.line}` : ''} — ${c.rule}`).join('\n');
    block(`self-review FAILED with ${last.critical.length} critical finding(s). Fix them and run /pr-self-review again:\n${list}`);
  }
  process.exit(0);
});
