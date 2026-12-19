import { lstat, readdir, readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, resolve, sep } from 'node:path';

/** Upper bound for a single file read off a checkout (sources, configs, docs). */
export const MAX_CHECKOUT_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Read a repository-relative file from a clone, or `null` when it can't be
 * read safely. A cloned repo is untrusted input — it can commit a symlink such
 * as `src/config.ts -> ../../../.env` that a plain `readFile(join(clone, rel))`
 * follows straight out of the checkout and into prompts, traces and the index.
 * Here the path must resolve (after symlinks) inside the clone, be a regular
 * file, and be at most `maxBytes`.
 *
 * Returns `null` for every refusal (escape, missing, directory, too big,
 * unreadable) — callers treat "no content" as "skip this file".
 */
export async function readContainedFile(
  cloneRoot: string,
  rel: string,
  opts: { maxBytes?: number } = {},
): Promise<string | null> {
  const maxBytes = opts.maxBytes ?? MAX_CHECKOUT_FILE_BYTES;
  if (!rel || isAbsolute(rel) || rel.includes('\0')) return null;
  try {
    const realRoot = await realpath(cloneRoot);
    const real = await realpath(resolve(realRoot, rel));
    if (real === realRoot || !real.startsWith(realRoot.endsWith(sep) ? realRoot : realRoot + sep)) {
      return null;
    }
    const info = await stat(real);
    if (!info.isFile() || info.size > maxBytes) return null;
    return await readFile(real, 'utf8');
  } catch {
    return null;
  }
}

const SKIP_DIRS = new Set(['.git', 'node_modules']);

/**
 * List regular files under `root` whose POSIX relative path passes `accept`.
 * Never follows symlinks (a symlinked file or dir is skipped), skips `.git` and
 * `node_modules` at any depth, enters other dot-directories, drops files over
 * `maxBytes`, and skips unreadable directories. Entries are visited in name order
 * (deterministic under `maxEntries`); `skipDirs` adds to the built-in skips. Once
 * `maxEntries` files are collected the walk stops and `onCapped` fires once.
 */
export async function listContainedFiles(
  root: string,
  opts: {
    accept: (rel: string) => boolean;
    maxBytes?: number;
    maxEntries?: number;
    skipDirs?: ReadonlySet<string>;
    onCapped?: () => void;
  },
): Promise<{ path: string; bytes: number; mtime: Date }[]> {
  const maxBytes = opts.maxBytes ?? MAX_CHECKOUT_FILE_BYTES;
  const out: { path: string; bytes: number; mtime: Date }[] = [];
  const max = opts.maxEntries ?? Infinity;
  let capped = false;
  const skip = (name: string): boolean => SKIP_DIRS.has(name) || !!opts.skipDirs?.has(name);
  const walk = async (dir: string, prefix: string): Promise<void> => {
    if (capped) return;
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const e of entries) {
      if (capped) return;
      const rel = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!skip(e.name)) await walk(join(dir, e.name), rel);
      } else if (e.isFile() && opts.accept(rel)) {
        try {
          const info = await lstat(join(dir, e.name));
          if (info.isFile() && info.size <= maxBytes) {
            out.push({ path: rel, bytes: info.size, mtime: info.mtime });
            if (out.length >= max) {
              capped = true;
              opts.onCapped?.();
            }
          }
        } catch {
          /* vanished or unreadable: skip */
        }
      }
    }
  };
  await walk(root, '');
  return out;
}
