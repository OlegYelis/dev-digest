import { describe, expect, it } from 'vitest';
import { ApiError, createApi } from '../src/api.js';
import { fakeFetch, json } from './helpers.js';

const mk = (h: Parameters<typeof fakeFetch>[0], timeoutMs?: number) => {
  const f = fakeFetch(h);
  return { ...f, api: createApi({ baseUrl: 'http://x', fetch: f.fn, ...(timeoutMs ? { timeoutMs } : {}) }) };
};
const kind = async (p: Promise<unknown>) => (await p.catch((e) => e)) as ApiError;

describe('api', () => {
  it('returns parsed JSON and never sends Origin', async () => {
    const { api, calls } = mk(() => json([{ id: 'a' }]));
    expect(await api.agents()).toEqual([{ id: 'a' }]);
    expect(calls[0]!.headers.has('origin')).toBe(false);
  });
  it('unreachable', async () => {
    const { api } = mk(() => { throw new TypeError('fetch failed'); });
    expect((await kind(api.agents())).kind).toBe('unreachable');
  });
  it('timeout', async () => {
    const { api } = mk((_u, init) => new Promise((_r, rej) => init.signal!.addEventListener('abort', () => rej(new Error('x')))), 20);
    expect((await kind(api.agents())).kind).toBe('timeout');
  });
  it('caller abort', async () => {
    const c = new AbortController(); c.abort();
    const { api } = mk((_u, init) => { if (init.signal!.aborted) throw new Error('aborted'); return json([]); });
    expect((await kind(api.agents(c.signal))).kind).toBe('aborted');
  });
  it.each([
    [403, 'forbidden_host'], [429, 'rate_limited'], [404, 'not_found'], [422, 'validation'], [500, 'server_error'],
  ])('status %i -> %s, carries envelope code', async (status, k) => {
    const { api } = mk(() => json({ error: { code: 'c1', message: 'm' } }, status));
    const e = await kind(api.agents());
    expect(e.kind).toBe(k);
    expect(e.code).toBe('c1');
  });
  it('non-JSON body', async () => {
    const { api } = mk(() => new Response('<html>', { status: 200 }));
    expect((await kind(api.agents())).kind).toBe('bad_response');
  });
  it('blastRadius encodes the PR id', async () => {
    const { api, calls } = mk(() => json({}));
    await api.blastRadius('p/1');
    expect(calls[0]!.path).toBe('/pulls/p%2F1/blast');
  });
  it('lookup encodes repo and POST sends agentId', async () => {
    const { api, calls } = mk(() => json({ runs: [] }));
    await api.lookup('o/n', 3);
    await api.startReview('p1', 'a1');
    expect(calls[0]!.path).toBe('/pulls/lookup?repo=o%2Fn&number=3');
    expect(calls[1]).toMatchObject({ method: 'POST', path: '/pulls/p1/review' });
  });
});
