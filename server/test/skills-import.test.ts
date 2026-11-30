import { describe, it, expect } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  extractSkillFromZip,
  parseSkillMarkdown,
  previewSkillImport,
  SkillImportError,
} from '../src/modules/skills/import.js';

const md = `---
name: flaky-test-patterns
description: "Spot flaky tests"
type: rubric
---

# Body
Check sleeps.`;

describe('parseSkillMarkdown', () => {
  it('reads name/description/type from frontmatter; body is the rest', () => {
    expect(parseSkillMarkdown(md, 'x')).toEqual({
      name: 'flaky-test-patterns',
      description: 'Spot flaky tests',
      type: 'rubric',
      body: '# Body\nCheck sleeps.',
    });
  });

  it('unknown or missing type → custom', () => {
    expect(parseSkillMarkdown('---\nname: a\ndescription: b\ntype: weird\n---\nx', 'f').type).toBe('custom');
    expect(parseSkillMarkdown('---\nname: a\ndescription: b\n---\nx', 'f').type).toBe('custom');
  });

  it('no frontmatter → slug of the file name, empty description', () => {
    expect(parseSkillMarkdown('Just text\r\n', 'My Cool_Skill')).toEqual({
      name: 'my-cool-skill',
      description: '',
      type: 'custom',
      body: 'Just text',
    });
  });

  it('broken frontmatter → error', () => {
    expect(() => parseSkillMarkdown('---\nname: a\nno closing', 'f')).toThrow(SkillImportError);
    expect(() => parseSkillMarkdown('---\nname: a\n  - nested\n---\nx', 'f')).toThrow(SkillImportError);
  });
});

describe('extractSkillFromZip', () => {
  it('extracts SKILL.md in a top-level folder and lists everything else as ignored', () => {
    const zip = zipSync({
      'flaky/SKILL.md': strToU8(md),
      'flaky/scripts/run.sh': strToU8('echo hi'),
    });
    const out = extractSkillFromZip(zip, 'upload.zip');
    expect(out.name).toBe('flaky-test-patterns');
    expect(out.body).toBe('# Body\nCheck sleeps.');
    expect(out.ignored_files).toEqual(['flaky/scripts/run.sh']);
  });

  it('SKILL.md at root without frontmatter → name from the archive name', () => {
    const zip = zipSync({ 'SKILL.md': strToU8('rules'), 'scripts/run.sh': strToU8('echo') });
    const out = extractSkillFromZip(zip, 'My Skill.zip');
    expect(out).toMatchObject({ name: 'my-skill', body: 'rules', ignored_files: ['scripts/run.sh'] });
  });

  it('no SKILL.md → error', () => {
    const zip = zipSync({ 'README.md': strToU8('x'), 'a/b/SKILL.md': strToU8('too deep') });
    expect(() => extractSkillFromZip(zip, 'a.zip')).toThrow(/No SKILL.md/);
  });

  it('oversized SKILL.md → error (not inflated)', () => {
    const zip = zipSync({ 'SKILL.md': strToU8('a'.repeat(70 * 1024)) });
    expect(() => extractSkillFromZip(zip, 'a.zip')).toThrow(/larger than 64 KB/);
  });

  it('garbage bytes → invalid archive', () => {
    expect(() => extractSkillFromZip(strToU8('not a zip'), 'a.zip')).toThrow(/not a valid .zip/);
  });
});

describe('previewSkillImport', () => {
  it('dispatches by extension; .md uses the file name as fallback', () => {
    expect(previewSkillImport('mocking.md', strToU8('body')).name).toBe('mocking');
    expect(() => previewSkillImport('x.exe', strToU8('x'))).toThrow(/Only .md and .zip/);
  });
});
