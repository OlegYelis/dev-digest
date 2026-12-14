import type { ReviewRecord } from '@devdigest/shared';
import { describe, expect, it } from 'vitest';
import { clip, fail, latestPerAgent, ok, pickFindings, redact } from '../src/format.js';
import { finding, review } from './helpers.js';

const rec = (o = {}) => review(o) as unknown as ReviewRecord;
const opts = { minSeverity: 'SUGGESTION' as const, limit: 30, detailed: false };

describe('format', () => {
  it('ok/fail shapes', () => {
    expect(ok({ a: 1 }).content[0]!.text).toBe('{"a":1}');
    expect(fail('x')).toMatchObject({ isError: true });
  });
  it('redacts secrets, also across the clip boundary', () => {
    const s = 'k sk-abcdefghijkl ghp_abcdefghijkl Bearer abcdefgh12345 AKIAABCDEFGHIJKLMNOP';
    expect(redact(s)).not.toMatch(/sk-abc|ghp_abc|abcdefgh12345|AKIAABC/);
    expect(clip('x'.repeat(10) + 'sk-' + 'a'.repeat(30), 14)).not.toContain('sk-a');
  });
  it('drops dismissed, sorts by severity, limits and flags truncation', () => {
    const r = rec({ findings: [
      finding({ id: 'a', severity: 'SUGGESTION' }), finding({ id: 'b', severity: 'CRITICAL' }),
      finding({ id: 'c', severity: 'WARNING', dismissed_at: 'x' }), finding({ id: 'd', severity: 'WARNING' }),
    ] });
    const out = pickFindings(r, { ...opts, limit: 2 });
    expect(out.findings.map((f) => f.id)).toEqual(['b', 'd']);
    expect(out).toMatchObject({ findings_total: 3, truncated: true });
  });
  it('min_severity filters; concise omits rationale, detailed adds it', () => {
    const r = rec();
    expect(pickFindings(r, { ...opts, minSeverity: 'CRITICAL' }).findings).toEqual([]);
    expect(pickFindings(r, opts).findings[0]).not.toHaveProperty('rationale');
    expect(pickFindings(r, { ...opts, detailed: true }).findings[0]).toMatchObject({ rationale: 'because', lines: '1-2' });
  });
  it('latestPerAgent: newest per agent, no summary rows', () => {
    const rs = [
      rec({ id: 'old', created_at: '2026-01-01T00:00:00Z' }),
      rec({ id: 'new', created_at: '2026-02-01T00:00:00Z' }),
      rec({ id: 's', kind: 'summary', created_at: '2026-03-01T00:00:00Z' }),
      rec({ id: 'other', agent_id: 'zz' }),
    ];
    expect(latestPerAgent(rs).map((r) => r.id).sort()).toEqual(['new', 'other']);
  });
});
