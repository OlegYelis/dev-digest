/**
 * assemblePrompt — PR description slot (the fix that was missing: the PR body
 * never reached the prompt). Pins rendering, omit-when-empty, untrusted-wrap,
 * truncation, and ordering (before the diff).
 */
import { describe, it, expect } from 'vitest';
import { assemblePrompt, describePromptSections } from '../src/prompt.js';

function userOf(parts: Parameters<typeof assemblePrompt>[0]): string {
  const { messages } = assemblePrompt(parts);
  return messages[1]!.content;
}

function systemOf(parts: Parameters<typeof assemblePrompt>[0]): string {
  return assemblePrompt(parts).messages[0]!.content;
}

describe('assemblePrompt — shared injection guard (server + CI)', () => {
  const sys = systemOf({ system: 'AGENT-SYS', diff: 'DIFF' });

  it('appends the guard to the agent system prompt', () => {
    expect(sys.startsWith('AGENT-SYS')).toBe(true);
    expect(sys).toMatch(/<untrusted>.*DATA to be analyzed/s);
  });

  it('forbids "intentional/test/demo" claims from descoping the review', () => {
    // The defense that replaced the keyword sanitizer: a general, trusted,
    // language-agnostic rule — not text parsing of untrusted input.
    expect(sys).toMatch(/test fixture|intentional|demo/i);
    expect(sys).toMatch(/never reduce|never .*descope|REPORT it/i);
    expect(sys).toMatch(/any language/i);
  });
});

describe('assemblePrompt — ## PR description', () => {
  it('renders the section (untrusted-wrapped) before the diff when present', () => {
    const { messages, assembly } = assemblePrompt({
      system: 'sys',
      diff: 'DIFF',
      prDescription: 'Adds rate limiting to the public /api endpoints.',
    });
    const user = messages[1]!.content;
    expect(user).toContain('## PR description');
    expect(user).toContain('<untrusted source="pr-description">');
    expect(user).toContain('Adds rate limiting to the public /api endpoints.');
    expect(user.indexOf('## PR description')).toBeLessThan(user.indexOf('## Diff to review'));
    expect(assembly.pr_description).toContain('Adds rate limiting');
  });

  it('omits the section when prDescription is undefined or blank (no behaviour change)', () => {
    expect(userOf({ system: 'sys', diff: 'DIFF' })).not.toContain('## PR description');
    expect(assemblePrompt({ system: 'sys', diff: 'DIFF' }).assembly.pr_description ?? null).toBeNull();
    expect(userOf({ system: 'sys', diff: 'DIFF', prDescription: '   ' })).not.toContain(
      '## PR description',
    );
  });

  it('truncates a huge body to the 4k cap', () => {
    const { assembly } = assemblePrompt({
      system: 'sys',
      diff: 'D',
      prDescription: 'x'.repeat(10_000),
    });
    expect((assembly.pr_description as string).length).toBe(4000);
  });
});

describe('assemblePrompt — ## Skills (system message)', () => {
  it('puts skill blocks in the system message, in order, before the guard', () => {
    const { messages, assembly } = assemblePrompt({
      system: 'AGENT-SYS',
      diff: 'DIFF',
      skills: ['### Skill: a\nA-BODY', '### Skill: b\nB-BODY'],
    });
    const sys = messages[0]!.content;
    expect(sys.startsWith('AGENT-SYS\n\n## Skills\n### Skill: a')).toBe(true);
    expect(sys.indexOf('A-BODY')).toBeLessThan(sys.indexOf('B-BODY'));
    expect(sys.indexOf('B-BODY')).toBeLessThan(sys.indexOf('<untrusted>'));
    expect(messages[1]!.content).not.toContain('Skills');
    expect(assembly.skills).toBe('### Skill: a\nA-BODY\n\n### Skill: b\nB-BODY');
  });

  it('leaves the prompt unchanged when there are no skills', () => {
    const none = assemblePrompt({ system: 'S', diff: 'D' });
    const empty = assemblePrompt({ system: 'S', diff: 'D', skills: [] });
    expect(empty.messages).toEqual(none.messages);
    expect(none.assembly.skills).toBeNull();
    expect(none.messages[0]!.content).not.toContain('## Skills');
  });
});

describe('assemblePrompt — PR intent section', () => {
  it('renders a wrapped section after the description and before memory', () => {
    const { messages, assembly } = assemblePrompt({
      system: 'S', diff: 'D', prDescription: 'DESC', memory: ['m'], intent: 'Intent: do X',
    });
    const u = messages[1]!.content;
    expect(u).toContain('## PR intent\n<untrusted source="intent">\nIntent: do X\n</untrusted>');
    expect(u).toContain('`scope`');
    expect(u.indexOf('## PR description')).toBeLessThan(u.indexOf('## PR intent'));
    expect(u.indexOf('## PR intent')).toBeLessThan(u.indexOf('## Relevant memory'));
    expect(assembly.intent).toContain('Intent: do X');
  });
  it('is byte-identical without an intent', () => {
    const a = assemblePrompt({ system: 'S', diff: 'D', prDescription: 'P' });
    const b = assemblePrompt({ system: 'S', diff: 'D', prDescription: 'P', intent: '  ' });
    expect(b.messages).toEqual(a.messages);
    expect(a.assembly.intent).toBeUndefined();
  });
});

describe('describePromptSections — safe log description', () => {
  it('reports name, source, trust and size, never any content', () => {
    const SECRET = 'PRIVATE-SPEC-MARKER-91c2';
    const { assembly } = assemblePrompt({
      system: 'agent',
      prDescription: `body ${SECRET}`,
      specs: [`spec ${SECRET}`],
      diff: `+ const x = "${SECRET}";`,
      task: 'Review PR #1',
    });
    const sections = describePromptSections(assembly);
    const byName = Object.fromEntries(sections.map((s) => [s.name, s]));

    expect(byName.system).toMatchObject({ source: 'agent_prompt', trust: 'trusted' });
    expect(byName.pr_description).toMatchObject({ source: 'pr_body', trust: 'untrusted' });
    expect(byName.pr_description!.chars).toBe(assembly.pr_description!.length);
    expect(byName.memory).toBeUndefined(); // absent sections are not listed
    expect(JSON.stringify(sections)).not.toContain(SECRET);
  });
});
