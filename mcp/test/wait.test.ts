import { describe, expect, it } from 'vitest';
import { ApiError, type Api } from '../src/api.js';
import { waitForRun } from '../src/wait.js';

const run = (status: string, error: string | null = null) => ({ run_id: 'r', status, error });
// Fake clock: sleep advances time, so the 110s deadline is exercised instantly.
function clock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => { t += ms; } };
}
const apiOf = (seq: (() => unknown)[]) => {
  let i = 0;
  return { runs: async () => { const f = seq[Math.min(i++, seq.length - 1)]!; return f() as never; } } as unknown as Api;
};

describe('waitForRun', () => {
  it('done after running', async () => {
    const r = await waitForRun(apiOf([() => [run('running')], () => [run('done')]]), 'p', 'r', clock());
    expect(r.state).toBe('done');
  });
  it('treats a not-yet-listed run as running (race)', async () => {
    const r = await waitForRun(apiOf([() => [], () => [run('done')]]), 'p', 'r', clock());
    expect(r.state).toBe('done');
  });
  it('failed / cancelled', async () => {
    expect((await waitForRun(apiOf([() => [run('failed', 'boom')]]), 'p', 'r', clock())).state).toBe('failed');
    expect((await waitForRun(apiOf([() => [run('cancelled')]]), 'p', 'r', clock())).state).toBe('cancelled');
  });
  it('times out at ~110s without throwing', async () => {
    const c = clock();
    const r = await waitForRun(apiOf([() => [run('running')]]), 'p', 'r', c);
    expect(r.state).toBe('timeout');
    expect(c.now()).toBeLessThanOrEqual(110_000);
    expect(c.now()).toBeGreaterThan(100_000);
  });
  it('429 skips the cycle', async () => {
    const r = await waitForRun(
      apiOf([() => { throw new ApiError('rate_limited', 'x'); }, () => [run('done')]]), 'p', 'r', clock());
    expect(r.state).toBe('done');
  });
  it('other API errors propagate', async () => {
    await expect(waitForRun(apiOf([() => { throw new ApiError('unreachable', 'x'); }]), 'p', 'r', clock())).rejects.toThrow();
  });
  it('abort stops waiting', async () => {
    const ac = new AbortController(); ac.abort();
    expect((await waitForRun(apiOf([() => [run('running')]]), 'p', 'r', { ...clock(), signal: ac.signal })).state).toBe('aborted');
  });
});
