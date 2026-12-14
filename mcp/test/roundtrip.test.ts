import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '../src/api.js';
import { createServer, INSTRUCTIONS } from '../src/server.js';
import { A1, fakeFetch, finding, json, review, RUN } from './helpers.js';

const agentRow = { id: A1, name: 'General', description: 'd', provider: 'x', model: 'm', system_prompt: 'SECRET PROMPT', enabled: true };
const err = (status: number, code: string) => json({ error: { code, message: code } }, status);

const BLAST = { changed_symbols: [], downstream: [], stats: { symbols: 0, callers: 0, endpoints: 0, crons: 0 }, summary: '0 changed symbols' };

interface World { runStatus: string; runError?: string; reviews: unknown[]; scan: unknown }
const world = (o: Partial<World> = {}): World => ({
  runStatus: 'done', reviews: [review()],
  scan: { candidates: [], sample_files: 0, scanned_at: null, status: 'idle', progress: null, error: null }, ...o,
});

// Fake clock: sleep advances time so the 110s deadline passes instantly.
function fakeClock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => { t += ms; } };
}

async function connect(w: World, wait = fakeClock()) {
  const f = fakeFetch((url, init) => {
    const p = url.pathname;
    if (p === '/agents') return json([agentRow]);
    if (p === '/repos') return json([{ id: 'repo1', full_name: 'Acme/App' }]);
    if (p === '/pulls/lookup') {
      const repo = url.searchParams.get('repo');
      if (repo !== 'acme/app') return err(404, 'repo_not_found');
      if (url.searchParams.get('number') !== '7') return err(404, 'pull_not_found');
      return json({ repo_id: 'repo1', pr_id: 'p1', number: 7, title: 't', head_sha: 'abc' });
    }
    if (p === '/pulls/p1/review' && init.method === 'POST') return json({ pr_id: 'p1', runs: [{ run_id: RUN, agent_id: A1, agent_name: 'General' }], reviews: [] });
    if (p === '/pulls/p1/runs') return json([{ run_id: RUN, status: w.runStatus, error: w.runError ?? null }]);
    if (p === '/pulls/p1/reviews') return json(w.reviews);
    if (p === '/pulls/p1/blast') return json(BLAST);
    if (p === '/repos/repo1/conventions') return json(w.scan);
    return err(404, 'nope');
  });
  const server = createServer({ api: createApi({ baseUrl: 'http://x', fetch: f.fn }), apiUrl: 'http://x' }, wait);
  const client = new Client({ name: 't', version: '0' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await server.connect(st);
  await client.connect(ct);
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = (await client.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] };
    return { ...r, text: r.content[0]!.text };
  };
  return { client, call, calls: f.calls };
}

let open: Client | undefined;
afterEach(async () => { await open?.close(); });
const start = async (w = world()) => { const c = await connect(w); open = c.client; return c; };
const base = { repo: 'acme/app', pr: 7 };

describe('tool surface', () => {
  it('exactly 5 tools, no outputSchema, flat args, annotations, short descriptions', async () => {
    const { client } = await start();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['get_blast_radius', 'get_conventions', 'get_findings', 'list_agents', 'run_agent_on_pr']);
    for (const t of tools) {
      expect(t.outputSchema, t.name).toBeUndefined();
      expect(t.description!.length, t.name).toBeLessThan(300);
      expect(t.annotations?.openWorldHint, t.name).toBe(false);
      expect(t.annotations?.readOnlyHint === true, t.name).toBe(t.name !== 'run_agent_on_pr');
      for (const p of Object.values((t.inputSchema as { properties?: Record<string, { type?: string }> }).properties ?? {})) {
        expect(['string', 'integer', 'number', 'boolean']).toContain(p.type);
      }
    }
    expect(tools.find((t) => t.name === 'run_agent_on_pr')!.annotations).toMatchObject({ destructiveHint: false, idempotentHint: false });
  });
  it('instructions: <= 2 sentences, < 500 chars', async () => {
    const { client } = await start();
    expect(client.getInstructions()).toBe(INSTRUCTIONS);
    expect(INSTRUCTIONS.length).toBeLessThan(500);
    expect(INSTRUCTIONS.split(/\.\s+(?=[A-Z])/).length).toBeLessThanOrEqual(2);
  });
});

describe('tools', () => {
  it('list_agents omits prompts', async () => {
    const { call } = await start();
    const r = await call('list_agents', {});
    expect(JSON.parse(r.text).agents[0]).toEqual({ id: A1, name: 'General', description: 'd', model: 'm', enabled: true });
    expect(r.text).not.toContain('SECRET PROMPT');
  });
  it('run_agent_on_pr done: verdict + concise findings', async () => {
    const { call } = await start();
    const r = await call('run_agent_on_pr', { ...base, agent: A1 });
    const j = JSON.parse(r.text);
    expect(j).toMatchObject({ status: 'done', run_id: RUN, verdict: 'approve', findings_total: 1, truncated: false });
    expect(j.findings[0]).not.toHaveProperty('rationale');
  });
  it('run_agent_on_pr still running -> running hint, not error, no cancel', async () => {
    const { call, calls } = await start(world({ runStatus: 'running' }));
    const r = await call('run_agent_on_pr', { ...base, agent: A1 });
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(r.text)).toMatchObject({ status: 'running', run_id: RUN });
    expect(calls.some((c) => c.path.includes('cancel'))).toBe(false);
  });
  it('run_agent_on_pr failed redacts the reason', async () => {
    const { call } = await start(world({ runStatus: 'failed', runError: 'bad key sk-abcdefghijklmnop' }));
    const r = await call('run_agent_on_pr', { ...base, agent: A1 });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/^Review failed: bad key \[redacted\]\./);
  });
  it('run_agent_on_pr cancelled', async () => {
    const { call } = await start(world({ runStatus: 'cancelled' }));
    expect((await call('run_agent_on_pr', { ...base, agent: A1 })).text).toBe('Review was cancelled in the UI.');
  });
  it('unknown agent: error and no POST sent', async () => {
    const { call, calls } = await start();
    const r = await call('run_agent_on_pr', { ...base, agent: '99999999-9999-4999-8999-999999999999' });
    expect(r.isError).toBe(true);
    expect(r.text).toContain('Call list_agents');
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });
  it('not-imported repo / unsynced PR hints', async () => {
    const { call } = await start();
    expect((await call('get_findings', { repo: 'x/y', pr: 7 })).text).toMatch(/^Repo x\/y is not imported/);
    expect((await call('get_findings', { repo: 'acme/app', pr: 9 })).text).toMatch(/^PR #9 is not synced/);
  });
  it('get_findings: latest per agent, hides dismissed and summary rows', async () => {
    const { call } = await start(world({ reviews: [
      review({ findings: [finding({ id: 'keep' }), finding({ id: 'gone', dismissed_at: 'x' })] }),
      review({ id: 'sum', kind: 'summary' }),
    ] }));
    const j = JSON.parse((await call('get_findings', { ...base, response_format: 'detailed' })).text);
    expect(j.reviews).toHaveLength(1);
    expect(j.reviews[0].findings.map((f: { id: string }) => f.id)).toEqual(['keep']);
    expect(j.reviews[0].findings[0].rationale).toBe('because');
  });
  it('get_findings: all_runs returns history newest first, default keeps latest per agent', async () => {
    const { call } = await start(world({ reviews: [
      review({ id: 'old', created_at: '2026-01-01T00:00:00Z' }),
      review({ id: 'new', created_at: '2026-02-01T00:00:00Z' }),
    ] }));
    expect(JSON.parse((await call('get_findings', base)).text).reviews).toHaveLength(1);
    const h = JSON.parse((await call('get_findings', { ...base, all_runs: true })).text);
    expect(h.reviews.map((r: { created_at: string }) => r.created_at)).toEqual(['2026-02-01T00:00:00Z', '2026-01-01T00:00:00Z']);
  });
  it('get_findings: empty, unknown run, running run', async () => {
    let c = await start(world({ reviews: [] }));
    expect(JSON.parse((await c.call('get_findings', base)).text)).toMatchObject({ reviews: [], hint: expect.stringContaining('run_agent_on_pr') });
    await open!.close();
    c = await start(world({ runStatus: 'running' }));
    open = c.client;
    expect(JSON.parse((await c.call('get_findings', { ...base, run_id: RUN })).text).status).toBe('running');
    const other = await c.call('get_findings', { ...base, run_id: '33333333-3333-4333-8333-333333333333' });
    expect(other.text).toMatch(/^Run .* not found for this PR/);
  });
  it('get_conventions: not scanned -> hint; scanned -> candidates', async () => {
    let c = await start();
    expect(JSON.parse((await c.call('get_conventions', { repo: 'acme/app' })).text)).toMatchObject({ repo: 'Acme/App', status: 'idle', hint: expect.stringContaining('Extract conventions') });
    await open!.close();
    c = await start(world({ scan: { candidates: [{ id: 'c1', rule: 'r', evidence_path: 'a.ts', evidence_snippet: 'S', confidence: 0.9, accepted: true }], sample_files: 1, scanned_at: '2026-01-01', status: 'idle', progress: null, error: null } }));
    open = c.client;
    const j = JSON.parse((await c.call('get_conventions', { repo: 'acme/app' })).text);
    expect(j.hint).toBeUndefined();
    expect(j.candidates[0]).not.toHaveProperty('evidence_snippet');
    const d = JSON.parse((await c.call('get_conventions', { repo: 'acme/app', response_format: 'detailed' })).text);
    expect(d.candidates[0].evidence_snippet).toBe('S');
  });
  it('get_conventions: only accepted by default, include_unaccepted returns all', async () => {
    const cand = (id: string, accepted: boolean) => ({ id, rule: 'r', evidence_path: 'a.ts', evidence_snippet: 'S', confidence: 0.9, accepted });
    const scan = (candidates: ReturnType<typeof cand>[]) => ({ scan: { candidates, sample_files: 1, scanned_at: '2026-01-01', status: 'idle', progress: null, error: null } });
    let c = await start(world(scan([cand('yes', true), cand('no', false)])));
    const ids = (j: { candidates: { id: string }[] }) => j.candidates.map((x) => x.id);
    expect(ids(JSON.parse((await c.call('get_conventions', { repo: 'acme/app' })).text))).toEqual(['yes']);
    expect(ids(JSON.parse((await c.call('get_conventions', { repo: 'acme/app', include_unaccepted: true })).text))).toEqual(['yes', 'no']);
    await open!.close();
    c = await start(world(scan([cand('no', false)])));
    const none = JSON.parse((await c.call('get_conventions', { repo: 'acme/app' })).text);
    expect(none.candidates).toEqual([]);
    expect(none.hint).toMatch(/include_unaccepted/);
  });
  it('get_conventions unknown repo', async () => {
    const { call } = await start();
    expect((await call('get_conventions', { repo: 'no/pe' })).text).toMatch(/not imported/);
  });
  it('get_blast_radius returns the API body plus repo/pr/note; only lookup + blast are called', async () => {
    const { call, calls } = await start();
    const r = await call('get_blast_radius', base);
    expect(r.isError).toBeFalsy();
    expect(JSON.parse(r.text)).toEqual({ repo: 'acme/app', pr: 7, ...BLAST, note: expect.any(String) });
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /pulls/lookup?repo=acme%2Fapp&number=7', 'GET /pulls/p1/blast']);
  });
  it('get_blast_radius unknown PR: not-synced hint, blast not called', async () => {
    const { call, calls } = await start();
    const r = await call('get_blast_radius', { repo: 'acme/app', pr: 9 });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/^PR #9 is not synced/);
    expect(calls.some((c) => c.path.endsWith('/blast'))).toBe(false);
  });
  it('invalid args rejected before any API call', async () => {
    const { call, calls } = await start();
    const r = await call('get_findings', { repo: 'bad repo', pr: 7 }).catch((e) => ({ isError: true, text: String(e) }));
    expect(r.isError).toBe(true);
    expect(calls).toHaveLength(0);
  });
  it('unreachable API -> next-step message', async () => {
    const server = createServer({ api: createApi({ baseUrl: 'http://x', fetch: (async () => { throw new TypeError('down'); }) as typeof fetch }), apiUrl: 'http://x' });
    const client = new Client({ name: 't', version: '0' });
    open = client;
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st); await client.connect(ct);
    const r = (await client.callTool({ name: 'list_agents', arguments: {} })) as { isError?: boolean; content: { text: string }[] };
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toContain('./scripts/dev.sh');
  });
});

describe('closed HTTP surface', () => {
  it('a full run of every tool only issues allowed calls; the sole non-GET is POST /pulls/:id/review', async () => {
    const { call, calls } = await start();
    await call('list_agents', {});
    await call('run_agent_on_pr', { ...base, agent: A1 });
    await call('get_findings', base);
    await call('get_conventions', { repo: 'acme/app' });
    await call('get_blast_radius', base);
    expect(calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`)).toEqual(['POST /pulls/p1/review']);
    for (const c of calls) {
      expect(c.path).not.toMatch(/\/repos\/[^/]+\/pulls|\/cancel|\/findings\//);
      expect(c.headers.has('origin')).toBe(false);
    }
  });
});
