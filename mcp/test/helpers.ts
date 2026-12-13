import type { Api } from '../src/api.js';

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

type Handler = (url: URL, init: RequestInit) => Response | Promise<Response>;

/** Fake fetch that records every call: [method, path+query]. */
export function fakeFetch(handler: Handler) {
  const calls: { method: string; path: string; headers: Headers }[] = [];
  const fn = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(String(input));
    calls.push({ method: init.method ?? 'GET', path: url.pathname + url.search, headers: new Headers(init.headers) });
    return handler(url, init);
  }) as typeof fetch;
  return { fn, calls };
}

export const A1 = '11111111-1111-4111-8111-111111111111';
export const RUN = '22222222-2222-4222-8222-222222222222';

export const finding = (over: Record<string, unknown> = {}) => ({
  id: 'f1', severity: 'WARNING', category: 'bug', title: 't', file: 'a.ts', start_line: 1, end_line: 2,
  rationale: 'because', suggestion: 'do x', confidence: 0.8, review_id: 'r1', accepted_at: null, dismissed_at: null,
  ...over,
});

export const review = (over: Record<string, unknown> = {}) => ({
  id: 'r1', pr_id: 'p1', agent_id: A1, run_id: RUN, agent_name: 'General', kind: 'review', verdict: 'approve',
  summary: 'ok', score: 90, model: 'm', created_at: '2026-01-01T00:00:00Z', findings: [finding()], ...over,
});

export type { Api };
