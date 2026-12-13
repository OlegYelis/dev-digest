import { describe, it, expect } from 'vitest';
import { toBlastRadius, type BlastResult } from '../src/modules/blast/helpers.js';

const sym = (name: string, file = 'src/lib.ts') => ({ name, file, kind: 'function' });
const caller = (file: string, symbol: string, viaSymbol: string, line = 1) => ({ file, symbol, viaSymbol, line, rank: 0 });
const base = (o: Partial<BlastResult>): BlastResult => ({ changedSymbols: [], callers: [], impactedEndpoints: [], ...o });

describe('toBlastRadius', () => {
  it('groups callers per symbol, ordered by first appearance in callers (rank), and unions facts', () => {
    const out = toBlastRadius(
      base({
        changedSymbols: [sym('low'), sym('high')],
        callers: [
          caller('a.ts', 'ha', 'high', 3),
          caller('b.ts', 'hb', 'high', 4),
          caller('c.ts', 'lc', 'low', 5),
        ],
        impactedEndpoints: ['IGNORED /x'],
        factsByFile: {
          'a.ts': { endpoints: ['GET /a', 'GET /shared'], crons: ['0 * * * *'] },
          'b.ts': { endpoints: ['GET /shared'], crons: [] },
          'c.ts': { endpoints: [], crons: [] },
          'unrelated.ts': { endpoints: ['GET /nope'], crons: ['nope'] },
        },
      }),
    );
    expect(out.downstream.map((d) => d.symbol)).toEqual(['high', 'low']);
    const high = out.downstream[0]!;
    expect(high.callers).toEqual([
      { name: 'ha', file: 'a.ts', line: 3, endpoints: ['GET /a', 'GET /shared'], crons: ['0 * * * *'] },
      { name: 'hb', file: 'b.ts', line: 4, endpoints: ['GET /shared'], crons: [] },
    ]);
    expect(high.endpoints_affected).toEqual(['GET /a', 'GET /shared']);
    expect(high.crons_affected).toEqual(['0 * * * *']);
    expect(out.stats).toEqual({ symbols: 2, callers: 3, endpoints: 2, crons: 1 });
    expect(out.summary).toBe('2 changed symbols, 3 callers, 2 endpoints, 1 cron');
    expect(out.degraded).toBeUndefined();
  });

  it('keeps a symbol without callers in changed_symbols/stats but not in downstream', () => {
    const out = toBlastRadius(
      base({ changedSymbols: [sym('a'), sym('orphan')], callers: [caller('x.ts', 'f', 'a')], factsByFile: {} }),
    );
    expect(out.changed_symbols.map((s) => s.name)).toEqual(['a', 'orphan']);
    expect(out.downstream.map((d) => d.symbol)).toEqual(['a']);
    expect(out.stats.symbols).toBe(2);
  });

  it('missing factsByFile entry gives endpoints []', () => {
    const out = toBlastRadius(base({ changedSymbols: [sym('a')], callers: [caller('x.ts', 'f', 'a')], factsByFile: {} }));
    expect(out.downstream[0]!.callers[0]!.endpoints).toEqual([]);
  });

  it('degraded: empty arrays, flat endpoint count in stats, no caller endpoints', () => {
    const out = toBlastRadius(
      base({
        changedSymbols: [sym('a')],
        callers: [caller('x.ts', 'f', 'a')],
        impactedEndpoints: ['GET /a', 'GET /b'],
        degraded: true,
        reason: 'no_data',
      }),
    );
    const d = out.downstream[0]!;
    expect(d.endpoints_affected).toEqual([]);
    expect(d.crons_affected).toEqual([]);
    expect('endpoints' in d.callers[0]!).toBe(false);
    expect('crons' in d.callers[0]!).toBe(false);
    expect(out.stats).toEqual({ symbols: 1, callers: 1, endpoints: 2, crons: 0 });
    expect(out.degraded).toBe(true);
    expect(out.reason).toBe('no_data');
    expect(out.summary).toBe('1 changed symbol, 1 caller, 2 endpoints, 0 crons (index degraded: no_data)');
  });

  it('missing factsByFile entry gives crons []', () => {
    const out = toBlastRadius(base({ changedSymbols: [sym('a')], callers: [caller('x.ts', 'f', 'a')], factsByFile: {} }));
    expect(out.downstream[0]!.callers[0]!.crons).toEqual([]);
  });

  it('index_sha: set on a full index, absent when empty/undefined or degraded', () => {
    const full = base({ changedSymbols: [sym('a')], callers: [caller('x.ts', 'f', 'a')], factsByFile: {} });
    expect(toBlastRadius(full, 'abc123').index_sha).toBe('abc123');
    expect('index_sha' in toBlastRadius(full)).toBe(false);
    expect('index_sha' in toBlastRadius(full, '')).toBe(false);
    expect('index_sha' in toBlastRadius({ ...full, degraded: true, reason: 'no_data' }, 'abc123')).toBe(false);
  });

  it('empty result: zero stats, empty downstream', () => {
    const out = toBlastRadius(base({}));
    expect(out.downstream).toEqual([]);
    expect(out.stats).toEqual({ symbols: 0, callers: 0, endpoints: 0, crons: 0 });
  });
});
