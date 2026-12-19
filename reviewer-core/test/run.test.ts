import { describe, it, expect } from 'vitest';
import type { LLMProvider, StructuredResult } from '@devdigest/shared';
import { MockLLMProvider, MockGitClient } from '../../server/src/adapters/mocks.js';
import { reviewPullRequest } from '../src/index.js';

/**
 * Engine-level test for reviewPullRequest (the core lifted out of the server's
 * runOneAgent). Uses the server's mock LLM + git so we exercise the real
 * assemble → completeStructured → reduce → grounding pipeline with no DB/SSE.
 */
describe('reviewPullRequest (engine)', () => {
  // One grounded finding (line 11 is in the MockGitClient diff) + one
  // hallucinated finding (line 999) the grounding gate must drop.
  const fixture = {
    verdict: 'request_changes',
    summary: 'secret key committed',
    score: 38,
    findings: [
      {
        id: 'f1',
        severity: 'CRITICAL',
        category: 'security',
        title: 'Hardcoded Stripe secret key',
        file: 'src/config.ts',
        start_line: 11,
        end_line: 11,
        rationale: 'sk_live in diff',
        confidence: 0.98,
        kind: 'finding',
      },
      {
        id: 'f-hallucinated',
        severity: 'WARNING',
        category: 'bug',
        title: 'phantom finding on a line not in the diff',
        file: 'src/config.ts',
        start_line: 999,
        end_line: 999,
        rationale: 'not real',
        confidence: 0.3,
        kind: 'finding',
      },
    ],
  };

  it('single-pass: assembles, grounds, drops the hallucinated finding', async () => {
    const llm = new MockLLMProvider('openai', { structured: fixture });
    const diff = await new MockGitClient().diff();

    const events: string[] = [];
    const outcome = await reviewPullRequest({
      systemPrompt: 'security reviewer',
      model: 'gpt-4.1',
      diff,
      llm,
      task: 'Review PR #482',
      onEvent: (e) => events.push(e.msg),
    });

    expect(outcome.mode).toBe('single-pass');
    expect(outcome.grounding).toBe('1/2 passed');
    expect(outcome.review.findings).toHaveLength(1);
    expect(outcome.review.findings[0]!.start_line).toBe(11);
    expect(outcome.dropped).toHaveLength(1);
    // Score is derived from the SURVIVING findings, not the model's self-reported
    // 38: one CRITICAL remains after grounding ⇒ 100 − 35 = 65.
    expect(outcome.review.score).toBe(65);
    // progress is surfaced (server bridges this onto SSE; runner logs it)
    expect(events.some((m) => m.includes('Citation grounding'))).toBe(true);
  });

  it('score is deterministic from findings: a clean approve scores 100', async () => {
    // Model "approves" but reports a nonsense low score (the cheap-model bug).
    // The engine must ignore that and score the zero findings as a perfect 100.
    const clean = { verdict: 'approve', summary: 'looks good', score: 10, findings: [] };
    const llm = new MockLLMProvider('openai', { structured: clean });
    const diff = await new MockGitClient().diff();

    const outcome = await reviewPullRequest({
      systemPrompt: 'security reviewer',
      model: 'deepseek/deepseek-v4-flash',
      diff,
      llm,
      task: 'Review PR #5',
    });

    expect(outcome.review.findings).toHaveLength(0);
    expect(outcome.review.score).toBe(100);
  });

  it('checkCancelled throwing aborts before the LLM call', async () => {
    const llm = new MockLLMProvider('openai', { structured: fixture });
    const diff = await new MockGitClient().diff();
    await expect(
      reviewPullRequest({
        systemPrompt: 's',
        model: 'gpt-4.1',
        diff,
        llm,
        checkCancelled: () => {
          throw new Error('cancelled');
        },
      }),
    ).rejects.toThrow('cancelled');
  });

  it('forwards sessionId to every LLM call (OpenRouter session grouping)', async () => {
    const seen: (string | undefined)[] = [];
    const recorder: LLMProvider = {
      id: 'openrouter',
      async completeStructured<T>(req): Promise<StructuredResult<T>> {
        seen.push(req.sessionId);
        return {
          data: fixture as unknown as T,
          model: req.model,
          tokensIn: 0,
          tokensOut: 0,
          costUsd: 0,
          raw: '',
          attempts: 1,
        };
      },
      async listModels() {
        return [];
      },
      async complete() {
        throw new Error('not used');
      },
      async embed() {
        return [];
      },
    };
    const diff = await new MockGitClient().diff();
    await reviewPullRequest({ systemPrompt: 's', model: 'm', diff, llm: recorder, sessionId: 'sess-abc' });
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((s) => s === 'sess-abc')).toBe(true);
  });
});

describe('reviewPullRequest — project context does not change call count', () => {
  const specs = [{ path: 'specs/a.md', content: 'Rule A' }];
  const review = { verdict: 'approve', summary: 'ok', score: 100, findings: [] };

  for (const strategy of ['single-pass', 'map-reduce'] as const) {
    it(`${strategy}: same completeStructured count with and without specs`, async () => {
      const base = await new MockGitClient().diff();
      // two files so map-reduce actually fans out
      const diff = { ...base, files: [base.files[0]!, { ...base.files[0]!, path: 'src/other.ts' }] };
      const count = async (withSpecs: boolean) => {
        const llm = new MockLLMProvider('openai', { structured: review });
        const out = await reviewPullRequest({
          systemPrompt: 's',
          model: 'm',
          diff,
          llm,
          strategy,
          ...(withSpecs ? { specs } : {}),
        });
        expect(out.mode).toBe(strategy);
        return llm.calls.filter((c) => c.method === 'completeStructured').length;
      };
      expect(await count(true)).toBe(await count(false));
    });
  }
});

describe('reviewPullRequest — scope filter', () => {
  const mk = (id: string, line: number, conf: number, scope: string) => ({
    id, severity: 'CRITICAL', category: 'bug', title: `t-${id}`, file: 'src/config.ts',
    start_line: line, end_line: line, rationale: 'r', confidence: conf, kind: 'finding', scope,
  });

  it('keeps one out-of-scope signal, recomputes the score, ignores ungrounded', async () => {
    const fx = {
      verdict: 'comment', summary: 's', score: 1,
      findings: [mk('a', 11, 0.5, 'out_of_scope'), mk('b', 11, 0.7, 'out_of_scope'), mk('ghost', 999, 0.99, 'out_of_scope')],
    };
    const llm = new MockLLMProvider('openai', { structured: fx });
    const diff = await new MockGitClient().diff();
    const events: string[] = [];
    const o = await reviewPullRequest({
      systemPrompt: 's', model: 'm', diff, llm, intent: 'Intent: x', onEvent: (e) => events.push(e.msg),
    });
    expect(o.review.findings.map((x) => x.id)).toEqual(['b']);
    expect(o.scopeFiltered).toHaveLength(1);
    expect(o.review.score).toBe(65);
    expect(events.some((m) => m.startsWith('Scope filter: dropped 1'))).toBe(true);
  });

  it('does nothing without an intent', async () => {
    const fx = { verdict: 'comment', summary: 's', score: 1, findings: [mk('a', 11, 0.5, 'out_of_scope'), mk('b', 11, 0.7, 'out_of_scope')] };
    const llm = new MockLLMProvider('openai', { structured: fx });
    const o = await reviewPullRequest({ systemPrompt: 's', model: 'm', diff: await new MockGitClient().diff(), llm });
    expect(o.review.findings).toHaveLength(2);
    expect(o.scopeFiltered).toEqual([]);
  });
});
