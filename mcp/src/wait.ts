import type { RunSummary } from '@devdigest/shared';
import { ApiError, type Api } from './api.js';

export type WaitResult =
  | { state: 'done'; run: RunSummary }
  | { state: 'failed'; run: RunSummary }
  | { state: 'cancelled'; run: RunSummary }
  | { state: 'timeout' }
  | { state: 'aborted' };

export interface WaitOptions {
  pollMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Injectable for tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  now?: () => number;
}

const defaultSleep = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done, { once: true });
  });

/**
 * Poll the PR's run history until `runId` leaves 'running', the deadline passes or the
 * caller aborts. Never cancels the run: stopping the wait must not waste a paid LLM run.
 */
export async function waitForRun(
  api: Api,
  prId: string,
  runId: string,
  { pollMs = 3000, timeoutMs = 110_000, signal, sleep = defaultSleep, now = Date.now }: WaitOptions = {},
): Promise<WaitResult> {
  const deadline = now() + timeoutMs;
  for (;;) {
    if (signal?.aborted) return { state: 'aborted' };
    try {
      const run = (await api.runs(prId, signal)).find((r) => r.run_id === runId);
      // Not listed yet (insert race) is treated like "still running".
      if (run && run.status !== 'running') {
        if (run.status === 'done' || run.status === 'failed' || run.status === 'cancelled') {
          return { state: run.status, run };
        }
        return { state: 'failed', run };
      }
    } catch (err) {
      if (err instanceof ApiError && err.kind === 'aborted') return { state: 'aborted' };
      // 429 shares the UI's per-IP budget: skip this cycle, keep waiting.
      if (!(err instanceof ApiError && err.kind === 'rate_limited')) throw err;
    }
    if (now() + pollMs > deadline) return { state: 'timeout' };
    await sleep(pollMs, signal);
  }
}
