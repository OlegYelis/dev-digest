import { describe, it, expect } from 'vitest';
import { parseUnifiedDiff } from '../src/diff.js';

const TWO_FILES = [
  'diff --git a/a.ts b/a.ts',
  '--- a/a.ts',
  '+++ b/a.ts',
  '@@ -1,2 +1,3 @@',
  ' one',
  '+two',
  ' three',
  'diff --git a/b.ts b/b.ts',
  '--- a/b.ts',
  '+++ b/b.ts',
  '@@ -5 +5 @@',
  '-old',
  '+new',
].join('\n');

describe('parseUnifiedDiff', () => {
  it('parses two files and tracks new-side line numbers', () => {
    const d = parseUnifiedDiff(TWO_FILES);
    // two files, a.ts's added line is new-side line 2
    expect(d.files.map((f) => f.path)).toEqual(['a.ts', 'b.ts']);
    expect(d.files[0]!.hunks[0]!.newLineNumbers).toEqual([1, 2, 3]);
    expect(d.files[1]!.additions).toBe(1);
  });

  it('returns no files for an empty string', () => {
    // nothing to parse
    expect(parseUnifiedDiff('').files).toHaveLength(0);
  });
});
