import { describe, it, expect } from 'vitest';
import { groundCandidates } from '../src/modules/conventions/helpers.js';

const files = new Map([['src/a.ts', 'export function foo() {\n  throw new AppError("x");\n}\n']]);
const c = (evidence_path: string, evidence_snippet: string, rule = 'Rule') => ({
  rule,
  evidence_path,
  evidence_snippet,
  confidence: 0.8,
});

describe('groundCandidates', () => {
  it('keeps verbatim snippets (whitespace-insensitive), drops invented ones', () => {
    const out = groundCandidates(
      [
        c('src/a.ts', 'throw   new AppError("x");'), // real, spacing differs
        c('src/a.ts', 'reply.status(500)'), // not in file
        c('src/other.ts', 'throw new AppError("x");'), // path never sent
        c('src/a.ts', '   '), // empty snippet
        c('src/a.ts', 'export function foo()', '  '), // empty rule
      ],
      files,
    );
    expect(out.map((x) => x.evidence_snippet)).toEqual(['throw   new AppError("x");']);
  });
});
