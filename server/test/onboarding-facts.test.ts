import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectCheckoutFacts } from '../src/modules/onboarding/facts.js';
import { buildFactsPrompt } from '../src/modules/onboarding/helpers.js';

describe('collectCheckoutFacts', () => {
  let base: string;
  const make = async (name: string, files: Record<string, string>): Promise<string> => {
    const root = join(base, name);
    for (const [f, c] of Object.entries(files)) {
      await mkdir(join(root, f, '..'), { recursive: true });
      await writeFile(join(root, f), c);
    }
    return root;
  };

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'dd-facts-'));
  });
  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('derives packages, frameworks, compose, env example, readme; ignores dist and .next', async () => {
    const root = await make('full', {
      'package.json': JSON.stringify({ scripts: { dev: 'next dev' }, dependencies: { next: '1' } }),
      'pnpm-lock.yaml': '',
      'api/package.json': JSON.stringify({ scripts: { start: 'node .' }, dependencies: { fastify: '1' } }),
      'docker-compose.yml': 'services: {}',
      '.env.example': 'A=1',
      'README.md': 'hello',
      'src/a.ts': 'x',
      'dist/x.js': 'x',
      '.next/y.js': 'y',
    });
    const f = await collectCheckoutFacts(root);
    expect(f.packages).toEqual([
      { dir: 'api', pm: 'pnpm', scripts: [{ name: 'start', cmd: 'node .' }] },
      { dir: '', pm: 'pnpm', scripts: [{ name: 'dev', cmd: 'next dev' }] },
    ]);
    expect(f.frameworks).toEqual(expect.arrayContaining(['next', 'fastify']));
    expect(f.compose).toEqual(['docker-compose.yml']);
    expect(f.hasEnvExample).toBe(true);
    expect(f.readme).toBe('hello');
    expect(f.readmes).toEqual(['README.md']);
    expect(f.structure).toEqual([{ dir: 'api', files: 1 }, { dir: 'src', files: 1 }]);
    expect(f.fileSet.has('dist/x.js')).toBe(false);
    expect(f.fileSet.has('.next/y.js')).toBe(false);
    expect(f.walkTruncated).toBe(false);
  });

  it('a lone main.go yields no packages and no compose (AC-39)', async () => {
    const f = await collectCheckoutFacts(await make('go', { 'main.go': 'package main' }));
    expect(f.packages).toEqual([]);
    expect(f.compose).toEqual([]);
    expect(f.readme).toBeNull();
  });

  it('detects README* at a package root but not in a plain subdirectory (AC-20)', async () => {
    const f = await collectCheckoutFacts(
      await make('readmes', {
        'server/package.json': JSON.stringify({ scripts: { dev: 'x' } }),
        'server/README.md': 'srv',
        'docs/README.md': 'docs',
      }),
    );
    expect(f.readmes).toEqual(['server/README.md']);
  });

  it('skips a malformed package.json (FM2)', async () => {
    const f = await collectCheckoutFacts(await make('bad', { 'package.json': '{nope', 'a.ts': 'x' }));
    expect(f.packages).toEqual([]);
  });

  it('does not read a README symlinked outside the clone', async () => {
    const root = await make('sym', { 'a.ts': 'x' });
    await writeFile(join(base, 'outside.txt'), 'SECRET');
    await symlink('../outside.txt', join(root, 'README.md'));
    const f = await collectCheckoutFacts(root);
    expect(f.readme).toBeNull();
  });

  it('a capped walk is flagged and the facts prompt says so', async () => {
    const root = await make('cap', { 'a.ts': '1', 'b.ts': '2', 'c.ts': '3', 'd.ts': '4', 'e.ts': '5' });
    const f = await collectCheckoutFacts(root, 3);
    expect(f.walkTruncated).toBe(true);
    expect(f.fileSet.size).toBe(3);
    const prompt = buildFactsPrompt({ ...f, routes: [], readingPath: [], criticalPaths: [] });
    expect(prompt).toContain('walk capped');
  });

  it('FM3/NFR-1: a README over 4,000 chars is cut to 4,000 and the prompt carries the truncated marker', async () => {
    const root = await make('bigreadme', { 'README.md': 'x'.repeat(6000) });
    const facts = await collectCheckoutFacts(root);
    const prompt = buildFactsPrompt({ ...facts, routes: [], readingPath: [], criticalPaths: [] });
    expect(prompt).toContain('x'.repeat(4000));
    expect(prompt).not.toContain('x'.repeat(4001));
    expect(prompt).toContain('[readme truncated]');
  });
});
