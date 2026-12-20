import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { isPushCommand, resolveCommand, runGate } from './test-gate.mjs';

const push = { tool_name: 'Bash', tool_input: { command: 'git push origin x' } };
const node = (code) => ({ command: process.execPath, args: ['-e', code], cwd: os.tmpdir(), timeoutMs: 5000 });

test('isPushCommand: real pushes', () => {
  for (const c of ['git push', 'git -C x push', 'git -c a=b push -f', 'ls && git push', 'echo $(git push)', 'a;\ngit push'])
    assert.equal(isPushCommand(c), true, c);
});

test('isPushCommand: mentions are not pushes', () => {
  for (const c of ['git status', 'echo "git push"', "git commit -m 'git push later'", 'cat <<EOF\ngit push\nEOF', 'git pushx'])
    assert.equal(isPushCommand(c), false, c);
});

test('git status: allowed, nothing run', () => {
  const r = runGate({ tool_name: 'Bash', tool_input: { command: 'git status' } }, node('process.exit(1)'));
  assert.equal(r.allow, true);
});

test('push + failing stub: deny with exit code and masked key', () => {
  const r = runGate(push, node("console.log('OPENAI_KEY=abc123 sk-abcdef1234567890'); process.exit(1)"));
  assert.equal(r.allow, false);
  assert.match(r.message, /exit code 1/);
  assert.doesNotMatch(r.message, /abcdef1234567890|abc123/);
});

test('push + failing stub: masks github_pat_, *_TOKEN and *_SECRET', () => {
  const r = runGate(push, node("console.log('GH_TOKEN=tok123 APP_SECRET: sec456 github_pat_11ABCxyz_987'); process.exit(1)"));
  assert.equal(r.allow, false);
  assert.doesNotMatch(r.message, /tok123|sec456|11ABCxyz/);
});

test('push + passing stub: allowed', () => {
  assert.equal(runGate(push, node('process.exit(0)')).allow, true);
});

test('injection after push runs only the fixed command', () => {
  const r = runGate({ tool_name: 'Bash', tool_input: { command: 'git push; rm -rf x $(evil)' } }, node("console.log('ran'); process.exit(1)"));
  assert.equal(r.allow, false);
  assert.match(r.message, /ran/);
});

test('bad cwd: deny naming the cause', () => {
  const r = runGate(push, { ...node('0'), cwd: path.join(os.tmpdir(), 'no-such-dir-xyz') });
  assert.equal(r.allow, false);
  assert.match(r.message, /directory not found/);
});

test('timeout: deny', () => {
  const r = runGate(push, { ...node('setTimeout(()=>{},10000)'), timeoutMs: 200 });
  assert.equal(r.allow, false);
  assert.match(r.message, /timeout/);
});

test('malformed input: deny', () => {
  assert.equal(runGate(null, node('0')).allow, false);
});

test('resolveCommand per platform', () => {
  const win = resolveCommand('win32', '/s');
  assert.equal(win.command, process.execPath);
  assert.deepEqual(win.args, [path.join('/s', 'node_modules', 'vitest', 'vitest.mjs'), 'run', 'eval-']);
  assert.deepEqual(resolveCommand('linux', '/s'), { command: 'pnpm', args: ['verify:l06'] });
});
