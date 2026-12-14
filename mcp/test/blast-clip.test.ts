import { describe, it, expect } from 'vitest';
import { clipBlast } from '../src/tools/get-blast-radius.js';

describe('clipBlast', () => {
  it('caps and redacts repo-derived strings, leaves numbers and short text alone', () => {
    const long = 'x'.repeat(400);
    const out = clipBlast({
      changed_symbols: [{ name: long, file: 'a.ts', kind: 'function' }],
      downstream: [
        {
          symbol: 's',
          callers: [{ name: 'c', file: 'b.ts', line: 3, endpoints: [`GET /${long}`], crons: ['ghp_abcdefghijklmnop'] }],
          endpoints_affected: ['GET /x'],
          crons_affected: [],
        },
      ],
      summary: 'ok',
      stats: { symbols: 1, callers: 1, endpoints: 1, crons: 1 },
    });
    expect(out.changed_symbols[0]!.name).toHaveLength(301); // 300 + ellipsis
    expect(out.downstream[0]!.callers[0]!.endpoints![0]!.length).toBe(301);
    expect(out.downstream[0]!.callers[0]!.crons).toEqual(['[redacted]']);
    expect(out.downstream[0]!.callers[0]!.line).toBe(3);
    expect(out.downstream[0]!.endpoints_affected).toEqual(['GET /x']);
    expect(out.stats).toEqual({ symbols: 1, callers: 1, endpoints: 1, crons: 1 });
  });
});
