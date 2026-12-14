import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readContainedFile, listContainedFiles } from '../src/platform/contained-read.js';
import { loadConfig } from '../src/platform/config.js';
import { parseChangedFiles } from '../src/adapters/astgrep/index.js';

/**
 * S6 — a cloned repo is untrusted: a committed symlink must never let a read
 * escape the clone (into ~/.devdigest/secrets.json, .env, …).
 */
describe('readContainedFile', () => {
  let base: string;
  let clone: string;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'dd-contained-'));
    clone = join(base, 'clone');
    await mkdir(join(clone, 'src'), { recursive: true });
    // Parseable TS, so a leaked read would surface as an extra symbol.
    await writeFile(join(base, 'secret.env'), 'export function leakedSecret() { return 1; }\n');
    await writeFile(join(clone, 'src', 'ok.ts'), 'export const ok = 1;\n');
    await symlink(join(base, 'secret.env'), join(clone, 'src', 'evil.ts'));
    await symlink('ok.ts', join(clone, 'src', 'alias.ts'));
    await writeFile(join(clone, 'big.txt'), 'x'.repeat(64));
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('reads a regular file inside the clone', async () => {
    expect(await readContainedFile(clone, 'src/ok.ts')).toBe('export const ok = 1;\n');
  });

  it('follows a symlink that stays inside the clone', async () => {
    expect(await readContainedFile(clone, 'src/alias.ts')).toBe('export const ok = 1;\n');
  });

  it('refuses a symlink pointing outside the clone', async () => {
    expect(await readContainedFile(clone, 'src/evil.ts')).toBeNull();
  });

  it('refuses ../ traversal, absolute paths, directories and oversize files', async () => {
    expect(await readContainedFile(clone, '../secret.env')).toBeNull();
    expect(await readContainedFile(clone, join(base, 'secret.env'))).toBeNull();
    expect(await readContainedFile(clone, 'src')).toBeNull();
    expect(await readContainedFile(clone, 'big.txt', { maxBytes: 10 })).toBeNull();
    expect(await readContainedFile(clone, 'missing.ts')).toBeNull();
  });

  it('the diff-scoped ast-grep parse skips an escaping symlink', async () => {
    const both = await parseChangedFiles(clone, ['src/ok.ts', 'src/evil.ts']);
    const okOnly = await parseChangedFiles(clone, ['src/ok.ts']);
    expect(both.symbols).toEqual(okOnly.symbols);
    expect(JSON.stringify(both)).not.toContain('leakedSecret');
  });
});

describe('listContainedFiles', () => {
  let base: string;
  let clone: string;

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'dd-list-'));
    clone = join(base, 'clone');
    for (const d of ['specs', 'node_modules/p/docs', '.git/docs', '.devdigest/specs', 'docs']) {
      await mkdir(join(clone, d), { recursive: true });
    }
    await writeFile(join(base, 'outside.md'), 'secret');
    await writeFile(join(clone, 'specs', 'a.md'), 'a');
    await symlink('../../outside.md', join(clone, 'specs', 'x.md'));
    await writeFile(join(clone, 'node_modules/p/docs/y.md'), 'y');
    await writeFile(join(clone, '.git/docs/z.md'), 'z');
    await writeFile(join(clone, 'docs', 'big.md'), 'x'.repeat(3 * 1024 * 1024));
    await writeFile(join(clone, '.devdigest/specs/c.md'), 'c');
  });

  afterAll(async () => {
    await rm(base, { recursive: true, force: true });
  });

  it('lists regular md files, incl. dot-dirs; skips symlinks, .git, node_modules, oversize', async () => {
    const files = await listContainedFiles(clone, { accept: (r) => r.endsWith('.md') });
    expect(files.map((f) => f.path).sort()).toEqual(['.devdigest/specs/c.md', 'specs/a.md']);
    expect(files.find((f) => f.path === 'specs/a.md')?.bytes).toBe(1);
  });
});

describe('loadConfig projectContextGlobs', () => {
  it('splits, trims and drops empty entries', () => {
    const c = loadConfig({ PROJECT_CONTEXT_GLOBS: 'a/**/*.md, b/*.md,, ' } as NodeJS.ProcessEnv);
    expect(c.projectContextGlobs).toEqual(['a/**/*.md', 'b/*.md']);
  });
  it('defaults when unset or blank', () => {
    const def = ['**/{specs,docs,insights}/**/*.md'];
    expect(loadConfig({} as NodeJS.ProcessEnv).projectContextGlobs).toEqual(def);
    expect(loadConfig({ PROJECT_CONTEXT_GLOBS: ' , ' } as NodeJS.ProcessEnv).projectContextGlobs).toEqual(def);
  });
});
