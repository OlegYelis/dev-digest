import { describe, it, expect } from 'vitest';
import {
  Review,
  Finding,
  Intent,
  BlastRadius,
  Risks,
  PrBriefRecord,
  PrBriefStored,
  PrHistory,
  SmartDiff,
  SmartDiffRole,
  Conformance,
  Onboarding,
  EvalRun,
  EvalExpectationItem,
  EvalDashboard,
  MemoryItem,
  RunTrace,
  Settings,
  Repo,
  PrDetail,
  SpecFile,
  IndexStatus,
} from '@devdigest/shared';

/**
 * Contract tests — parse/round-trip the fixtures from data.jsx/data2.jsx
 * so feature agents can rely on the schemas matching the prototype data.
 */
describe('AI contracts parse fixtures', () => {
  it('Review + Finding (data.jsx VERDICT/FINDINGS)', () => {
    const review = Review.parse({
      verdict: 'request_changes',
      summary: 'Two blockers before merge.',
      score: 61,
      findings: [
        {
          id: 'f1',
          severity: 'CRITICAL',
          category: 'security',
          title: 'Hardcoded Stripe secret key in commit',
          file: 'src/config.ts',
          start_line: 12,
          end_line: 12,
          rationale: 'Line 12 contains a literal `sk_live_` Stripe key.',
          suggestion: 'Move to env and rotate.',
          confidence: 0.98,
          kind: 'secret_leak',
        },
      ],
    });
    expect(review.findings).toHaveLength(1);
    expect(review.score).toBe(61);
  });

  it('lethal-trifecta Finding variant', () => {
    const f = Finding.parse({
      id: 'f2',
      severity: 'CRITICAL',
      category: 'security',
      title: 'Lethal trifecta',
      file: 'src/api/public/webhooks.ts',
      start_line: 61,
      end_line: 74,
      rationale: 'all three legs present',
      confidence: 0.79,
      kind: 'lethal_trifecta',
      trifecta_components: ['private_data_access', 'untrusted_input', 'exfil_path'],
      evidence: [{ component: 'untrusted_input', file: 'src/api/public/webhooks.ts', line: 61 }],
    });
    expect(f.trifecta_components).toContain('exfil_path');
  });

  it('Intent / BlastRadius / Risks / PrHistory', () => {
    expect(() =>
      Intent.parse({ intent: 'x', in_scope: ['a'], out_of_scope: ['b'], risk_areas: [] }),
    ).not.toThrow();
    expect(() =>
      BlastRadius.parse({
        changed_symbols: [{ name: 'rateLimit', file: 'a.ts', kind: 'function' }],
        downstream: [
          {
            symbol: 'rateLimit',
            callers: [{ name: 'publicRouter', file: 'b.ts', line: 23, endpoints: ['GET /x'], crons: ['c'] }],
            endpoints_affected: ['GET /x'],
            crons_affected: ['c'],
          },
        ],
        summary: 's',
        stats: { symbols: 1, callers: 1, endpoints: 1, crons: 1 },
        index_sha: 'dec1b5e',
      }),
    ).not.toThrow();
    const degradedBlast = {
      changed_symbols: [],
      downstream: [],
      summary: 's',
      stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0 },
      degraded: true,
      reason: 'no_data',
    };
    expect(() => BlastRadius.parse(degradedBlast)).not.toThrow();
    expect(() => BlastRadius.parse({ ...degradedBlast, reason: 'bogus' })).toThrow();
    expect(() => BlastRadius.parse({ ...degradedBlast, index_sha: '../x?y#z' })).toThrow(); // hex only
    expect(() =>
      Risks.parse({
        risks: [{ kind: 'security', title: 't', explanation: 'e', severity: 'high', file_refs: [] }],
      }),
    ).not.toThrow();
    expect(() =>
      PrHistory.parse({
        history: [
          {
            pr_number: 401,
            title: 't',
            merged_at: '2026-03-18',
            author: 'a',
            files_overlap: [],
            notes: 'n',
          },
        ],
      }),
    ).not.toThrow();
  });

  it('SmartDiff (data.jsx DIFF)', () => {
    const d = SmartDiff.parse({
      groups: [
        {
          role: 'core',
          files: [{ path: 'a.ts', additions: 84, deletions: 0, finding_lines: [28, 52] }],
        },
      ],
      split_suggestion: { too_big: false, total_lines: 285, proposed_splits: [] },
    });
    expect(d.groups[0]!.role).toBe('core');
  });

  it('SmartDiff accepts all five roles and rejects unknown ones', () => {
    const roles = ['core', 'tests', 'wiring', 'docs', 'boilerplate'] as const;
    const d = SmartDiff.parse({
      groups: roles.map((role) => ({
        role,
        files: [{ path: `${role}.ts`, additions: 1, deletions: 0, finding_lines: [] }],
      })),
      split_suggestion: { too_big: false, total_lines: 5, proposed_splits: [] },
    });
    expect(d.groups.map((g) => g.role)).toEqual([...roles]);
    expect(SmartDiffRole.safeParse('foo').success).toBe(false);
  });

  it('Conformance / Onboarding / EvalRun / MemoryItem', () => {
    expect(() =>
      Conformance.parse({
        spec_id: 's1',
        spec_title: 'Spec',
        items: [{ requirement: 'r', status: 'implemented' }],
        completeness_pct: 80,
      }),
    ).not.toThrow();
    const meta = {
      index_reason: null,
      files_indexed: 10,
      files_skipped: 1,
      index_sha: 'abc',
      hotness_available: false,
      generated_at: '2026-12-14T00:00:00Z',
    };
    const section = { kind: 'architecture', title: 'T', body: 'b', links: [] };
    const full = Onboarding.parse({ ...meta, status: 'full', reason: null, sections: [section] });
    // section without files/commands defaults to []
    expect(full.sections[0]).toMatchObject({ files: [], commands: [] });
    expect(() =>
      Onboarding.parse({
        ...meta,
        status: 'partial',
        reason: null,
        sections: [
          {
            ...section,
            kind: 'reading_path',
            files: [{ path: 'a.ts', note: 'why', percentile: 90, importers: 3 }],
            unavailable: null,
          },
        ],
      }),
    ).not.toThrow();
    expect(() =>
      Onboarding.parse({
        ...meta,
        status: 'skeleton',
        reason: 'index_unavailable',
        index_reason: 'index_failed',
        index_sha: null,
        sections: [{ ...section, kind: 'critical_paths', unavailable: 'index_failed' }],
      }),
    ).not.toThrow();
    expect(() => Onboarding.parse({ sections: [section] })).toThrow();
    expect(() =>
      EvalRun.parse({
        recall: 0.82,
        precision: 0.91,
        citation_accuracy: 0.95,
        traces_passed: 17,
        traces_total: 20,
        duration_ms: 12000,
        cost_usd: 0.23,
        per_trace: [{ name: 't01', pass: true, expected: 'x', actual: 'x' }],
      }),
    ).not.toThrow();
    expect(() =>
      MemoryItem.parse({
        content: 'c',
        scope: 'team',
        kind: 'decision',
        confidence: 0.92,
        sources: [{ pr: 401, context: 'ctx' }],
      }),
    ).not.toThrow();
  });

  it('RunTrace (data2.jsx TRACE single-document)', () => {
    const trace = RunTrace.parse({
      config: { agent: 'Security Reviewer', version: 'v7', model: 'gpt-4.1', pr: 482, source: 'local' },
      stats: { duration_ms: 8200, tokens_in: 14820, tokens_out: 1240, findings: 3, grounding: '3/3 passed' },
      prompt_assembly: { system: 's', user: 'u' },
      tool_calls: [{ tool: 'read_file', args: "'src/config.ts'", meta: '1,240 bytes', ms: 120 }],
      raw_output: '{}',
      memory_pulled: [{ pr: 288, text: 'verified via stripe-signature' }],
      specs_read: ['specs/security-baseline.md'],
      log: [{ t: '00.00', kind: 'info', msg: 'started' }],
    });
    expect(trace.tool_calls).toHaveLength(1);
  });
});

describe('platform DTOs', () => {
  it('Settings defaults + passthrough', () => {
    const s = Settings.parse({ extra_key: 'x' });
    expect(s.theme).toBe('dark');
    expect((s as Record<string, unknown>).extra_key).toBe('x');
  });

  it('Repo + PrDetail', () => {
    expect(() =>
      Repo.parse({
        id: 'r1',
        workspace_id: 'w1',
        owner: 'acme',
        name: 'payments-api',
        full_name: 'acme/payments-api',
        default_branch: 'main',
        clone_path: null,
        last_polled_at: null,
        created_by: null,
      }),
    ).not.toThrow();
    expect(() =>
      PrDetail.parse({
        number: 482,
        title: 't',
        author: 'a',
        branch: 'b',
        base: 'main',
        head_sha: 'sha',
        additions: 1,
        deletions: 0,
        files_count: 1,
        status: 'open',
        files: [],
        commits: [],
      }),
    ).not.toThrow();
  });
});

describe('Project Context contracts', () => {
  it('SpecFile with only path parses', () => {
    expect(SpecFile.parse({ path: 'specs/a.md' }).path).toBe('specs/a.md');
  });

  it('IndexStatus without documents parses', () => {
    expect(IndexStatus.parse({ status: 'done', pct: 100 }).documents).toBeUndefined();
  });

  it('RunTrace without specs_missing defaults to []', () => {
    const trace = RunTrace.parse({
      config: { agent: 'a', model: 'm' },
      stats: { duration_ms: 1, tokens_in: 1, tokens_out: 1, findings: 0, grounding: '0/0' },
      prompt_assembly: { system: 's', user: 'u' },
      tool_calls: [],
      raw_output: '',
      memory_pulled: [],
      specs_read: [],
      log: [],
    });
    expect(trace.specs_missing).toEqual([]);
  });
});

describe('PrBrief contracts', () => {
  const stored = () => ({
    summary: 'Adds a brief.',
    risks: {
      risks: [
        { kind: 'security', title: 't', explanation: 'e', severity: 'high', file_refs: ['a.ts'] },
      ],
    },
    review_focus: [{ file: 'a.ts', line: 3, reason: 'start here' }],
    head_sha: 'abc1234',
    generated_at: '2026-12-14T00:00:00Z',
    provider: 'openai',
    model: 'm',
    missing: [{ input: 'issue', ref: '#1', reason: 'not_found_or_forbidden' }],
  });
  const record = () => ({
    ...stored(),
    intent: { intent: 'i', in_scope: [], out_of_scope: [], risk_areas: [] },
    blast: {
      changed_symbols: [],
      downstream: [],
      summary: 's',
      stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0 },
    },
    history: { history: [] },
    pr_id: 'p1',
    stale: false,
  });

  it('PrBriefRecord accepts a full fixture', () => {
    expect(PrBriefRecord.parse(record()).pr_id).toBe('p1');
  });

  it('stored object without intent/blast/history parses', () => {
    expect(PrBriefStored.safeParse(stored()).success).toBe(true);
  });

  it('rejects review_focus line 0', () => {
    const r = record();
    r.review_focus[0].line = 0;
    expect(PrBriefRecord.safeParse(r).success).toBe(false);
  });

  it('rejects empty summary', () => {
    expect(PrBriefRecord.safeParse({ ...record(), summary: '' }).success).toBe(false);
  });

  it('rejects severity critical', () => {
    const r = record();
    r.risks.risks[0].severity = 'critical';
    expect(PrBriefRecord.safeParse(r).success).toBe(false);
  });
});

describe('eval contracts', () => {
  const item = { expectation: 'must_find', file: 'a.ts', start_line: 1 };

  // start_line is 1-based, so 0 must be rejected
  it('EvalExpectationItem rejects start_line 0', () => {
    expect(EvalExpectationItem.safeParse({ ...item, start_line: 0 }).success).toBe(false);
  });

  // end_line before start_line is invalid and reported on end_line
  it('EvalExpectationItem rejects end_line < start_line', () => {
    const r = EvalExpectationItem.safeParse({ ...item, start_line: 5, end_line: 4 });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues[0].path).toEqual(['end_line']);
  });

  // a dashboard with no runs has null metrics ("—" in the UI)
  it('EvalDashboard accepts null metrics', () => {
    const r = EvalDashboard.safeParse({
      owner_kind: 'agent',
      owner_id: 'a',
      owner_name: 'A',
      model: 'm',
      runs_total: 0,
      dataset_version: 1,
      cases_total: 0,
      current: { recall: null, precision: null, citation_accuracy: null, traces_passed: 0, traces_total: 0, cost_usd: null },
      delta: { recall: null, precision: null, citation_accuracy: null },
      trend: [],
      recent_runs: [],
      alert: null,
    });
    expect(r.success).toBe(true);
  });
});
