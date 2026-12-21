import { describe, it, expect } from 'vitest';
import {
  buildDraft,
  configSnapshot,
  deltaPts,
  regressionAlert,
  slugFromTitle,
  toCaseListItem,
  validateCaseInput,
  type DraftSource,
} from '../src/modules/eval/helpers.js';

const DIFF = [
  'diff --git a/src/a.ts b/src/a.ts',
  '--- a/src/a.ts',
  '+++ b/src/a.ts',
  '@@ -1,2 +1,3 @@',
  ' one',
  '+two',
  ' three',
].join('\n');

const item = (over: Record<string, unknown> = {}) => ({
  expectation: 'must_find',
  file: 'src/a.ts',
  start_line: 2,
  ...over,
});
const input = (over: Record<string, unknown> = {}) => ({
  name: 'case',
  input_diff: DIFF,
  input_files: null,
  input_meta: null,
  expected_output: [item()],
  notes: null,
  ...over,
});
const check = (over: Record<string, unknown>) => validateCaseInput(input(over) as never);

describe('validateCaseInput', () => {
  // Each invalid AC-12 / NFR-3 input names the failing field.
  const bigBody = 'x'.repeat(65537);
  it.each([
    ['empty name', { name: '  ' }, 'name'],
    ['zero-file diff', { input_diff: 'not a diff' }, 'input_diff'],
    ['diff over 512 KB', { input_diff: DIFF + ' '.repeat(524289) }, 'input_diff'],
    ['start_line 0', { expected_output: [item({ start_line: 0 })] }, 'expected_output[0].start_line'],
    ['end before start', { expected_output: [item({ start_line: 3, end_line: 2 })] }, 'expected_output[0].end_line'],
    ['must_find file not in diff', { expected_output: [item({ file: 'other.ts' })] }, 'expected_output[0].file'],
    ['51 items', { expected_output: Array.from({ length: 51 }, () => item()) }, 'expected_output'],
    ['non-array expected', { expected_output: {} }, 'expected_output'],
    ['meta body over 64 KB', { input_meta: { pr_body: bigBody } }, 'input_meta.pr_body'],
    ['bad finding id', { input_meta: { source_finding_id: 'nope' } }, 'input_meta.source_finding_id'],
  ])('%s -> field', (_n, over, field) => {
    const r = check(over);
    // Expect the validator to reject and name the field.
    expect(r.ok).toBe(false);
    expect(r.ok ? null : r.field).toBe(field);
  });

  it('defaults a missing end_line to start_line (AC-13)', () => {
    const r = check({ expected_output: [item({ start_line: 12 })], input_diff: DIFF.replace('+1,3', '+10,5') });
    // A valid case keeps the item with end_line = start_line.
    expect(r.ok && r.items[0]?.end_line).toBe(12);
  });

  it('allows a must_not_flag file outside the diff', () => {
    expect(check({ expected_output: [item({ expectation: 'must_not_flag', file: 'other.ts' })] }).ok).toBe(true);
  });
});

const src = (dismissedAt: Date | null): DraftSource => ({
  finding: {
    id: 'f1',
    file: 'src/a.ts',
    startLine: 4,
    endLine: 6,
    severity: 'WARNING',
    category: 'bug',
    title: 'Null deref in Parser!',
    dismissedAt,
  },
  agentId: 'ag1',
  pr: { title: 'PR title', body: null },
});

describe('buildDraft / slugFromTitle', () => {
  it('accepted finding -> must_find with end_line copied (AC-2)', () => {
    const d = buildDraft(src(null), '@@ -1 +1 @@\n+x');
    // The expectation mirrors the finding's range and the owner is the review agent.
    expect(d.expected_output).toEqual([
      expect.objectContaining({ expectation: 'must_find', file: 'src/a.ts', start_line: 4, end_line: 6 }),
    ]);
    expect(d.owner_id).toBe('ag1');
    expect(d.input_diff).toContain('diff --git a/src/a.ts b/src/a.ts\n--- a/src/a.ts\n+++ b/src/a.ts\n@@');
  });

  it('dismissed finding -> must_not_flag (AC-3)', () => {
    const d = buildDraft(src(new Date(0)), 'p');
    expect((d.expected_output as Array<{ expectation: string }>)[0]?.expectation).toBe('must_not_flag');
  });

  it('truncates the PR body to the cap', () => {
    const s = src(null);
    s.pr.body = 'é'.repeat(40000);
    const meta = buildDraft(s, 'p').input_meta as { pr_body: string };
    expect(new TextEncoder().encode(meta.pr_body).length).toBeLessThanOrEqual(65536);
  });

  it('slugifies titles', () => {
    expect(slugFromTitle('Null deref in Parser!')).toBe('null-deref-in-parser');
    expect(slugFromTitle('!!!')).toBe('eval-case');
  });
});

describe('regressionAlert / deltaPts', () => {
  const run = (over: Record<string, unknown> = {}) => ({
    recall: 0.9,
    precision: 0.9,
    citation_accuracy: 0.9,
    dataset_version: 3,
    agent_version: 7,
    ...over,
  });

  it('reports the metric, drop in points and version', () => {
    // Precision fell 2 pts on the same dataset.
    expect(regressionAlert(run({ precision: 0.88 }), run())).toEqual({
      metric: 'precision',
      drop_pts: 2,
      agent_version: 7,
    });
  });

  it('is null when equal or up', () => {
    expect(regressionAlert(run(), run())).toBeNull();
    expect(regressionAlert(run({ recall: 1 }), run())).toBeNull();
  });

  it('is null across dataset versions', () => {
    expect(regressionAlert(run({ precision: 0.5, dataset_version: 4 }), run())).toBeNull();
  });

  it('ignores null metrics', () => {
    expect(deltaPts(null, 0.5)).toBeNull();
    expect(regressionAlert(run({ recall: null }), run())).toBeNull();
  });
});

describe('configSnapshot (A-2)', () => {
  const agent = {
    provider: 'openai',
    model: 'm',
    systemPrompt: 'sp',
    strategy: 'auto',
    outputSchema: null,
    ciFailOn: 'never',
    repoIntel: false,
  };
  const link = (id: string, order: number, enabled: boolean) => ({
    order,
    enabled,
    skill: { id, name: `s-${id}`, description: 'd', body: `body-${id}`, version: 2 },
  });

  it('keeps an unchecked link in place, with a body only for injected skills', () => {
    const snap = configSnapshot(agent, [link('a', 0, true), link('b', 1, false), link('c', 2, true)], new Set(['a', 'c']));
    // Link order preserved; the disabled link is recorded but not injected and has no body.
    expect(snap.skills.map((s) => [s.id, s.order, s.enabled, s.injected])).toEqual([
      ['a', 0, true, true],
      ['b', 1, false, false],
      ['c', 2, true, true],
    ]);
    expect(snap.skills[1]).not.toHaveProperty('body');
    expect(snap.skills[0]?.body).toBe('d\n\nbody-a');
    expect(snap.system_prompt).toBe('sp');
  });
});

describe('toCaseListItem expected_count', () => {
  it('counts only must_find items (AC-8)', () => {
    const row = {
      id: 'c1', ownerKind: 'agent' as const, ownerId: 'a', name: 'n', inputDiff: '', inputFiles: [], inputMeta: {},
      expectedOutput: [item(), item({ expectation: 'must_not_flag' })], notes: null, revision: 1,
    };
    // Expected: the must_not_flag item is not counted, in the row and in last_result.
    const r = toCaseListItem(row, 'passed', { pass: true, keptCount: 0, durationMs: 1, costUsd: 0 });
    expect(r.expected_count).toBe(1);
    expect(r.last_result?.expected_count).toBe(1);
    expect(toCaseListItem({ ...row, expectedOutput: [item({ expectation: 'must_not_flag' })] }, 'never_run', null).expected_count).toBe(0);
  });
});
