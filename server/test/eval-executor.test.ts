import { describe, it, expect } from 'vitest';
import type { StructuredRequest, StructuredResult } from '@devdigest/shared';
import { MockLLMProvider } from '../src/adapters/mocks.js';
import { EvalRunExecutor, type EvalRunStore, type Logger } from '../src/modules/eval/run-executor.js';

// Lines 8-12 of src/config.ts are added, so line 10 is grounded and line 999 is not.
const DIFF = [
  'diff --git a/src/config.ts b/src/config.ts',
  '--- a/src/config.ts',
  '+++ b/src/config.ts',
  '@@ -7,0 +8,5 @@',
  '+const SECRET_DIFF_TEXT = 1;',
  '+b',
  '+c',
  '+d',
  '+e',
  '',
].join('\n');

const finding = (id: string, line: number) => ({
  id,
  severity: 'CRITICAL',
  category: 'security',
  title: `t-${id}`,
  file: 'src/config.ts',
  start_line: line,
  end_line: line,
  rationale: 'r',
  confidence: 0.9,
  kind: 'finding',
});
const review = (...f: ReturnType<typeof finding>[]) => ({ verdict: 'comment', summary: 's', score: 50, findings: f });
const mustFind = { expectation: 'must_find', file: 'src/config.ts', start_line: 10, end_line: 10 };

type Row = Record<string, any>;
function fakeStore(caseCount: number, opts: { failSave?: boolean } = {}) {
  const cases: Row[] = Array.from({ length: caseCount }, (_, i) => ({
    id: `c${i}`,
    caseName: `case ${i}`,
    inputDiff: DIFF,
    inputMeta: { pr_title: 'Add config' },
    expectedOutput: [mustFind],
  }));
  const snapshot = structuredClone(cases);
  const run: Row = {
    provider: 'openai',
    model: 'm',
    configSnapshot: { system_prompt: 'sp', strategy: 'single-pass', skills: [] },
  };
  const saved = new Map<string, Row>();
  let finished: Row | undefined;
  const store = {
    // Snapshot rows are frozen copies; `cases` stands for the live, editable cases.
    runDetail: async () => ({ run, ownerName: 'a', cases: snapshot }),
    markRunning: async () => {},
    saveCaseResult: async (id: string, patch: Row) => {
      if (opts.failSave) throw new Error('db down');
      saved.set(id, patch);
    },
    finishRun: async (_id: string, patch: Row) => {
      finished = patch;
    },
  } as unknown as EvalRunStore;
  return { store, cases, saved, finished: () => finished };
}

function capturingLogger() {
  const records: unknown[] = [];
  const logger: Logger = { info: (o, m) => records.push([o, m]), error: (o, m) => records.push([o, m]) };
  return { logger, records };
}

const exec = (store: EvalRunStore, llm: MockLLMProvider, extra: { caseTimeoutMs?: number; logger?: Logger } = {}) =>
  new EvalRunExecutor({
    store,
    getLlm: async () => llm,
    logger: extra.logger ?? capturingLogger().logger,
    caseTimeoutMs: extra.caseTimeoutMs ?? 5_000,
    maxRetries: 0,
  }).execute('ws', 'run1');

/** Mock whose completeStructured is driven per call. */
class ScriptedLLM extends MockLLMProvider {
  constructor(
    private script: (n: number) => Promise<unknown>,
    private costUsd: number | null = 0.5,
  ) {
    super('openai');
  }
  override async completeStructured<T>(req: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const n = this.calls.filter((c) => c.method === 'completeStructured').length;
    this.calls.push({ method: 'completeStructured', req });
    const data = await this.script(n);
    return { data: data as T, model: 'm', tokensIn: 1, tokensOut: 1, costUsd: this.costUsd, raw: '{}', attempts: 1 };
  }
}

describe('EvalRunExecutor', () => {
  // AC-19: only grounded findings are scored; the off-hunk one is counted as an invalid citation.
  it('keeps 1 grounded finding and drops 1 off-hunk one', async () => {
    const s = fakeStore(1);
    await exec(s.store, new MockLLMProvider('openai', { structured: review(finding('a', 10), finding('b', 999)) }));
    expect(s.saved.get('c0')).toMatchObject({ status: 'passed', keptCount: 1 });
    expect(s.finished()).toMatchObject({ status: 'completed', invalidCitations: 1, recall: 1, errored: 0 });
  });

  // AC-18: editing the live case mid-run does not change the frozen expectation.
  it('scores against the snapshot even if the live case changes mid-run', async () => {
    const s = fakeStore(1);
    const llm = new ScriptedLLM(async () => {
      s.cases[0]!.expectedOutput = []; // a "live edit" of the case while the LLM call is running
      return review(finding('a', 10));
    });
    await exec(s.store, llm);
    expect(s.saved.get('c0')).toMatchObject({ status: 'passed', recall: 1 });
  });

  // AC-25: one of three throws → partial, metrics over the other two.
  it('marks the run partial when 1 of 3 cases throws', async () => {
    const s = fakeStore(3);
    const llm = new ScriptedLLM(async (n) => {
      if (n === 1) throw new Error('boom');
      return review(finding('a', 10));
    });
    await exec(s.store, llm);
    expect(s.saved.get('c1')).toMatchObject({ status: 'errored', error: 'boom', costUsd: null });
    expect(s.finished()).toMatchObject({ status: 'partial', errored: 1, casesTotal: 3, casesPassed: 2, recall: 1 });
  });

  it('marks the run failed when every case throws', async () => {
    const s = fakeStore(2);
    await exec(s.store, new ScriptedLLM(async () => Promise.reject(new Error('boom'))));
    expect(s.finished()).toMatchObject({ status: 'failed', errored: 2, recall: null, precision: null });
  });

  // FM4: a never-resolving call hits the per-case deadline.
  it('errors a case with "timeout" when the model never answers', async () => {
    const s = fakeStore(1);
    await exec(s.store, new ScriptedLLM(() => new Promise(() => {})), { caseTimeoutMs: 20 });
    expect(s.saved.get('c0')).toMatchObject({ status: 'errored', error: 'timeout' });
  });

  // AC-28 / A-6: cost is the exact sum when all priced, null when any case errored.
  it('sums cost when all cases are priced', async () => {
    const s = fakeStore(2);
    await exec(s.store, new ScriptedLLM(async () => review(finding('a', 10))));
    expect(s.finished()!.costUsd).toBe(1);
  });

  it('makes run cost null when a case errored', async () => {
    const s = fakeStore(2);
    await exec(s.store, new ScriptedLLM(async (n) => (n === 0 ? Promise.reject(new Error('x')) : review(finding('a', 10)))));
    expect(s.finished()!.costUsd).toBeNull();
  });

  it('makes run cost null when a case is unpriced', async () => {
    const s = fakeStore(1);
    const llm = new ScriptedLLM(async () => review(finding('a', 10)), null);
    await exec(s.store, llm);
    expect(s.finished()!.costUsd).toBeNull();
  });

  // NFR-2: one engine call per case.
  it('makes exactly one LLM call per case', async () => {
    const s = fakeStore(3);
    const llm = new MockLLMProvider('openai', { structured: review(finding('a', 10)) });
    await exec(s.store, llm);
    expect(llm.calls.filter((c) => c.method === 'completeStructured')).toHaveLength(3);
  });

  // NFR-6: the diff text never reaches the logs.
  it('never logs the diff text', async () => {
    const s = fakeStore(1);
    const { logger, records } = capturingLogger();
    await exec(s.store, new MockLLMProvider('openai', { structured: review(finding('a', 10)) }), { logger });
    expect(JSON.stringify(records)).not.toContain('SECRET_DIFF_TEXT');
    expect(records.length).toBeGreaterThan(0);
  });

  // FM17: a store failure marks the run failed instead of leaving it running.
  it('marks the run failed when the store throws', async () => {
    const s = fakeStore(1, { failSave: true });
    await exec(s.store, new MockLLMProvider('openai', { structured: review(finding('a', 10)) }));
    expect(s.finished()).toMatchObject({ status: 'failed', error: 'db down' });
  });
});
