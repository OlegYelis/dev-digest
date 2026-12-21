import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (pkg: 'server' | 'client', file: string): string =>
  readFileSync(resolve(__dirname, `../../${pkg}/src/vendor/shared/contracts/${file}`), 'utf8').replace(/\r\n/g, '\n');

const slice = (src: string, from: string, to: string): string => {
  const a = src.indexOf(from);
  const b = src.indexOf(to, a);
  if (a < 0 || b < 0) throw new Error(`banner not found: ${from} / ${to}`);
  return src.slice(a, b);
};

describe('eval contract parity (server vs client vendored copy)', () => {
  it.each([
    ['eval-ci.ts', '// Eval — case input', '// Compose Review'],
    ['knowledge.ts', '// ---- Eval ----', '// ---- Memory ----'],
  ])('%s eval section is identical in both copies', (file, from, to) => {
    // Expected: the two vendored copies never drift in the eval section.
    expect(slice(read('client', file), from, to)).toBe(slice(read('server', file), from, to));
  });
});
