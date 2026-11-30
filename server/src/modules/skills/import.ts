import { unzipSync } from 'fflate';
import { scanForInjection } from '@devdigest/reviewer-core';
import { SkillType, type SkillImportPreview } from '@devdigest/shared';
import { FALLBACK_SKILL_NAME, MAX_SKILL_MD_BYTES, SKILL_MD } from './constants.js';

/**
 * S6–S8 — pure import parsing (no I/O). Only `SKILL.md` is ever decompressed;
 * nothing is written to disk or executed.
 */

export class SkillImportError extends Error {}

/** Kebab slug of a file/folder name (fallback name when there is no frontmatter). */
export function slugify(raw: string): string {
  const slug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');
  return slug || FALLBACK_SKILL_NAME;
}

type Extracted = Omit<SkillImportPreview, 'injection'>;
type ParsedSkill = Omit<Extracted, 'ignored_files'>;

/**
 * Parse `SKILL.md`: optional leading `---` frontmatter with name/description/type.
 * shortcut: flat scalar keys only, switch to a YAML lib if skills need nested frontmatter
 */
export function parseSkillMarkdown(text: string, fallbackName: string): ParsedSkill {
  const src = text.replace(/^﻿/, '').replace(/\r\n/g, '\n');
  const fallback = slugify(fallbackName);
  if (!src.startsWith('---\n')) {
    return { name: fallback, description: '', type: 'custom', body: src.trim() };
  }
  const end = src.indexOf('\n---', 3);
  const afterEnd = end === -1 ? -1 : end + 4;
  if (end === -1 || (afterEnd < src.length && src[afterEnd] !== '\n')) {
    throw new SkillImportError('Frontmatter is not closed with a "---" line');
  }
  const meta: Record<string, string> = {};
  for (const line of src.slice(4, end).split('\n')) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const m = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) throw new SkillImportError(`Unsupported frontmatter line: "${line.trim()}"`);
    meta[m[1]!.toLowerCase()] = m[2]!.trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  const type = SkillType.safeParse(meta.type);
  return {
    name: meta.name || fallback,
    description: meta.description ?? '',
    type: type.success ? type.data : 'custom',
    body: src.slice(afterEnd).trim(),
  };
}

const decode = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes);

export function extractSkillFromMarkdown(bytes: Uint8Array, filename: string): Extracted {
  if (bytes.length > MAX_SKILL_MD_BYTES) {
    throw new SkillImportError(`SKILL.md is larger than ${MAX_SKILL_MD_BYTES / 1024} KB`);
  }
  return { ...parseSkillMarkdown(decode(bytes), filename.replace(/\.md$/i, '')), ignored_files: [] };
}

/** `SKILL.md` at the archive root, or inside exactly one top-level folder. */
const isSkillEntry = (name: string) => name === SKILL_MD || /^[^/]+\/SKILL\.md$/.test(name);

export function extractSkillFromZip(bytes: Uint8Array, filename: string): Extracted {
  const ignored: string[] = [];
  const candidates: string[] = [];
  let oversized = false;
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, {
      // Decide per entry from the central directory BEFORE inflating anything.
      // fflate inflates into a fixed buffer of `originalSize`, so a lying header can't bomb.
      filter: (f) => {
        if (f.name.endsWith('/')) return false;
        if (!isSkillEntry(f.name)) {
          ignored.push(f.name);
          return false;
        }
        candidates.push(f.name);
        if (f.originalSize > MAX_SKILL_MD_BYTES) {
          oversized = true;
          return false;
        }
        return true;
      },
    });
  } catch {
    throw new SkillImportError('The file is not a valid .zip archive');
  }
  if (oversized) {
    throw new SkillImportError(`SKILL.md is larger than ${MAX_SKILL_MD_BYTES / 1024} KB`);
  }
  if (candidates.length === 0) {
    throw new SkillImportError('No SKILL.md found at the archive root or in its top-level folder');
  }
  if (candidates.length > 1) {
    throw new SkillImportError(`The archive has more than one SKILL.md: ${candidates.join(', ')}`);
  }
  const entry = candidates[0]!;
  const folder = entry.includes('/') ? entry.split('/')[0]! : filename.replace(/\.zip$/i, '');
  return { ...parseSkillMarkdown(decode(files[entry]!), folder), ignored_files: ignored };
}

/** Dispatch by file extension. */
export function previewSkillImport(filename: string, bytes: Uint8Array): SkillImportPreview {
  let p: Extracted;
  if (/\.zip$/i.test(filename)) p = extractSkillFromZip(bytes, filename);
  else if (/\.md$/i.test(filename)) p = extractSkillFromMarkdown(bytes, filename);
  else throw new SkillImportError('Only .md and .zip files can be imported');
  return { ...p, injection: scanForInjection(p.name, p.description, p.body) };
}
