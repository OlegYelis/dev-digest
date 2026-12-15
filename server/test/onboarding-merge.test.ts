import { describe, it, expect } from 'vitest';
import { mergeNarrative } from '../src/modules/onboarding/merge.js';
import { buildSkeleton } from '../src/modules/onboarding/helpers.js';
import { OnboardingNarrative, type OnboardingFacts } from '../src/modules/onboarding/constants.js';

const facts: OnboardingFacts = {
  extCounts: [], frameworks: [], structure: [],
  packages: [{ dir: 'server', pm: 'pnpm', scripts: [{ name: 'dev', cmd: '' }, { name: 'test', cmd: '' }] }],
  compose: [], hasEnvExample: false, readmes: [], readme: null, routes: [],
  readingPath: [{ path: 'a.ts', note: null, percentile: 90, importers: 2 }, { path: 'b.ts', note: null, percentile: 80, importers: 1 }],
  criticalPaths: ['a.ts', 'b.ts'], walkTruncated: false,
};
const ok = { usable: true, reason: null };
const sk = buildSkeleton(facts, ok);
const ctx = { fileSet: new Set(['a.ts', 'b.ts', 'src/server.ts']), scripts: [{ dir: 'server', name: 'dev' }, { dir: 'server', name: 'test' }], hasRunFacts: true };
const sec = (kind: string, over: object = {}) => ({ kind, body: `${kind} body`, ...over });
const narr = (sections: object[]) => OnboardingNarrative.parse({ sections });
const KINDS = ['architecture', 'critical_paths', 'local_run', 'reading_path', 'first_tasks'];

describe('mergeNarrative', () => {
  it('fixed order; unknown and duplicate kinds dropped, missing filled from skeleton (AC-32)', () => {
    const out = mergeNarrative(sk, narr([sec('architecture'), sec('routes_and_apis'), sec('architecture', { body: 'dup' })]), ctx);
    expect(out.map((s) => s.kind)).toEqual(KINDS);
    expect(out[0]!.body).toBe('architecture body');
    expect(out[4]).toEqual(sk[4]);
  });
  it('keeps the deterministic file list, takes notes by exact path, ignores extras and reorder (AC-25/26/51)', () => {
    const out = mergeNarrative(sk, narr([
      sec('reading_path', { items: [{ path: 'b.ts', note: 'second' }, { path: 'e.ts', note: 'invented' }] }),
      sec('critical_paths', { items: [{ path: 'a.ts', note: ' core\n thing ' }] }),
    ]), ctx);
    expect(out[3]!.files.map((f) => f.path)).toEqual(['a.ts', 'b.ts']);
    expect(out[3]!.files.map((f) => f.note)).toEqual([null, 'second']);
    expect(out[3]!.files[0]).toMatchObject({ percentile: 90, importers: 2 });
    expect(out[1]!.files.map((f) => [f.path, f.note])).toEqual([['a.ts', 'core thing'], ['b.ts', null]]);
  });
  it('unavailable graph sections stay skeleton (AC-27)', () => {
    const down = buildSkeleton(facts, { usable: false, reason: 'flag_off' });
    const out = mergeNarrative(down, narr([sec('reading_path'), sec('critical_paths')]), ctx);
    expect(out[1]).toEqual(down[1]);
    expect(out[3]).toEqual(down[3]);
  });
  it('diagram only on architecture (AC-33)', () => {
    const out = mergeNarrative(sk, narr([sec('architecture', { diagram: 'flowchart LR' }), sec('local_run', { diagram: 'flowchart LR' })]), ctx);
    expect(out[0]!.diagram).toBe('flowchart LR');
    expect(out[2]!.diagram).toBeNull();
  });
  it('filters links and body links to the file set, titles come from the server (AC-35)', () => {
    const out = mergeNarrative(sk, narr([sec('architecture', {
      title: 'LLM title', body: '[x](src/ghost.ts) [y](https://evil) [ok](src/server.ts)',
      links: [{ label: 's', path: 'src/server.ts' }, { label: 'g', path: 'src/ghost.ts' }],
    })]), ctx);
    expect(out[0]!.links).toEqual([{ label: 's', path: 'src/server.ts' }]);
    expect(out[0]!.body).toBe('x y [ok](src/server.ts)');
    expect(out[0]!.title).toBe('Architecture overview');
  });
  it('local_run keeps only collected-script commands (AC-36)', () => {
    const out = mergeNarrative(sk, narr([sec('local_run', { commands: ['cd server && pnpm dev', 'pnpm start', 'pnpm dev; rm -rf ~'] })]), ctx);
    expect(out[2]!.commands).toEqual(['cd server && pnpm run dev']);
  });
  it('every command dropped -> commands [] and LLM body kept (no fallback by decision, F9)', () => {
    const out = mergeNarrative(sk, narr([sec('local_run', { commands: ['rm -rf /'] })]), ctx);
    expect(out[2]!.commands).toEqual([]);
    expect(out[2]!.body).toBe('local_run body');
  });
  it('no scripts/compose forces "no run scripts detected" over LLM output (AC-39)', () => {
    const out = mergeNarrative(sk, narr([sec('local_run', { commands: ['pnpm dev'] })]), { ...ctx, scripts: [], hasRunFacts: false });
    expect(out[2]!.body.toLowerCase()).toContain('no run scripts detected');
    expect(out[2]!.commands).toEqual([]);
  });
});
