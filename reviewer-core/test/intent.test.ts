import { describe, it, expect } from 'vitest';
import type { Finding, UnifiedDiff } from '@devdigest/shared';
import { MockLLMProvider } from '../../server/src/adapters/mocks.js';
import {
  outlineDiff,
  buildIntentPrompt,
  classifyIntent,
  applyScopeFilter,
  renderIntent,
} from '../src/intent.js';

const raw = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1,3 +1,4 @@ export function a() {',
  ' const secretContext = 1;',
  '+const addedLine = "SECRET_ADDED";',
  '-const removedLine = 2;',
  'diff --git a/src/b.ts b/src/b.ts',
  '@@ -5,1 +5,1 @@',
  '+x',
].join('\n');
const diff: UnifiedDiff = {
  raw,
  files: [
    { path: 'src/a.ts', additions: 1, deletions: 1, hunks: [] },
    { path: 'src/b.ts', additions: 1, deletions: 0, hunks: [] },
  ],
};

function f(over: Partial<Finding>): Finding {
  return {
    id: 'x', severity: 'CRITICAL', category: 'bug', title: 't', file: 'a', start_line: 1,
    end_line: 1, rationale: 'r', confidence: 0.5, ...over,
  };
}

describe('outlineDiff', () => {
  it('emits only file + hunk header lines, never +/-/context lines', () => {
    const out = outlineDiff(diff);
    expect(out).toContain('src/a.ts (+1 −1)');
    expect(out).toContain('@@ -1,3 +1,4 @@ export function a() {');
    expect(out).not.toMatch(/SECRET_ADDED|removedLine|secretContext/);
    for (const l of out.split('\n')) expect(l.trimStart()).not.toMatch(/^[+-]/);
  });
  it('caps files and hunks', () => {
    const out = outlineDiff(diff, { maxFiles: 1 });
    expect(out).not.toContain('src/b.ts');
    expect(out).toContain('1 more file');
  });
});

describe('buildIntentPrompt', () => {
  it('wraps untrusted inputs and truncates the body', () => {
    const { messages, components } = buildIntentPrompt({
      title: 'T', body: 'b'.repeat(5000), sources: [{ label: 'issue-1', text: 'ISSUE' }], outline: 'o',
    });
    const user = messages[1]!.content;
    expect(user).toContain('<untrusted source="pr-description">');
    expect(user).toContain('<untrusted source="issue-1">');
    expect(user).toContain('<untrusted source="files">');
    expect(components.find((c) => c.name === 'body')!.chars).toBe(5000);
  });
  it('caps the body at INTENT_BODY_MAX_CHARS and lists unavailable plan/spec refs', () => {
    const { messages, components } = buildIntentPrompt({
      title: 'T', body: 'b'.repeat(20000), unavailable: ['Plan/spec: notion.so/x (auth_required)'], outline: 'o',
    });
    expect(components.find((c) => c.name === 'body')!.chars).toBe(16000);
    expect(messages[1]!.content).toContain('Plan/spec: notion.so/x (auth_required)');
    expect(messages[0]!.content).toContain('Plan/spec');
  });
});

describe('classifyIntent', () => {
  it('returns the structured intent', async () => {
    const data = { intent: 'i', in_scope: ['a'], out_of_scope: [], risk_areas: [] };
    const llm = new MockLLMProvider('openai', { structuredBySchema: { Intent: data } });
    const r = await classifyIntent({ llm, model: 'm', input: { title: 't', outline: 'o' } });
    expect(r.intent).toEqual(data);
  });
});

describe('applyScopeFilter', () => {
  it('keeps only the strongest of several out-of-scope CRITICALs', () => {
    const r = applyScopeFilter([
      f({ id: '1', scope: 'out_of_scope', confidence: 0.4 }),
      f({ id: '2', scope: 'out_of_scope', confidence: 0.9 }),
      f({ id: '3', scope: 'out_of_scope', confidence: 0.6 }),
    ]);
    expect(r.kept.map((x) => x.id)).toEqual(['2']);
    expect(r.signal!.id).toBe('2');
    expect(r.filtered).toHaveLength(2);
  });
  it('drops out-of-scope SUGGESTIONs and never makes one the signal', () => {
    const r = applyScopeFilter([f({ severity: 'SUGGESTION', scope: 'out_of_scope' })]);
    expect(r.kept).toHaveLength(0);
    expect(r.signal).toBeNull();
  });
  it('keeps out-of-scope security WARNING+ and leaves in-scope / null untouched', () => {
    const r = applyScopeFilter([
      f({ id: 's', severity: 'WARNING', category: 'security', scope: 'out_of_scope' }),
      f({ id: 'i', scope: 'in_scope' }),
      f({ id: 'n', scope: null }),
      f({ id: 'u' }),
      f({ id: 'o', scope: 'out_of_scope' }),
    ]);
    expect(r.kept.map((x) => x.id)).toEqual(['s', 'i', 'n', 'u', 'o']);
    expect(r.filtered).toHaveLength(0);
  });
});

describe('renderIntent', () => {
  it('includes risk areas only when present', () => {
    const base = { intent: 'i', in_scope: ['a'], out_of_scope: [] };
    expect(renderIntent({ ...base, risk_areas: [] })).not.toContain('Risk areas');
    expect(renderIntent({ ...base, risk_areas: [{ label: 'auth', kind: 'security' }] })).toContain(
      'Risk areas: auth (security)',
    );
  });
});
