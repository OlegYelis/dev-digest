import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(import.meta.dirname, '../src');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );
const texts = files(src).map((f) => [f, readFileSync(f, 'utf8')] as const);

describe('guards', () => {
  it('@devdigest/shared is only imported with `import type`', () => {
    for (const [f, t] of texts) {
      for (const m of t.matchAll(/^import\s+(?!type\b)[^;]*from\s+'@devdigest\/shared[^']*'/gm)) {
        throw new Error(`${f}: value import ${m[0]}`);
      }
    }
  });
  it('no console.log in src (stdout is the protocol)', () => {
    for (const [f, t] of texts) expect(t, f).not.toMatch(/console\.log/);
  });
  it('package.json has no DB / reviewer-core / server deps', () => {
    const pkg = JSON.parse(readFileSync(join(src, '../package.json'), 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).join(' ');
    expect(deps).not.toMatch(/drizzle|postgres|pg\b|reviewer-core|fastify/);
  });
});
