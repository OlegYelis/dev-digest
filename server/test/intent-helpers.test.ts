import { describe, it, expect } from 'vitest';
import {
  extractIssueRefs,
  extractDocLinks,
  redactRef,
  deriveConfidence,
  toIntentDto,
} from '../src/modules/reviews/helpers.js';

const repo = { owner: 'o', name: 'r' };

describe('extractIssueRefs', () => {
  it('prioritises closing keywords, dedups, handles urls and cross-repo', () => {
    const refs = extractIssueRefs(
      'see #3 and fixes #7, Closes x/y#9, https://github.com/a/b/issues/4 and #7 again',
      repo,
    );
    expect(refs.map((r) => `${r.owner}/${r.name}#${r.number}`)).toEqual([
      'o/r#7',
      'x/y#9',
      'a/b#4',
      'o/r#3',
    ]);
  });
  it('caps at 5', () => {
    expect(extractIssueRefs('#1 #2 #3 #4 #5 #6 #7', repo)).toHaveLength(5);
  });
});

describe('extractDocLinks', () => {
  it('classifies blob / fetch / gist / auth-required / relative, ignores plain pages', () => {
    const links = extractDocLinks(
      [
        'https://github.com/o/r/blob/main/docs/plan.md',
        'https://example.com/specs/plan.md',
        'https://gist.github.com/me/abc123',
        'https://www.notion.so/team/Plan-123?token=secret',
        'https://team.atlassian.net/wiki/x',
        'https://example.com/page',
        'http://example.com/insecure.md',
        'https://example.com/pic.png',
        '[plan](docs/plans/x.md#top) and ./specs/intent.md and /server/specs/a.md and [up](../secret.md)',
      ].join(' '),
      20,
    );
    expect(links.map((l) => l.type)).toEqual([
      'github-blob', 'fetch', 'fetch', 'unavailable', 'unavailable', 'repo-file', 'repo-file', 'repo-file',
    ]);
    expect(links[0]).toMatchObject({ owner: 'o', repo: 'r', ref: 'main', path: 'docs/plan.md' });
    expect(links[2]).toMatchObject({ url: 'https://gist.github.com/me/abc123/raw' });
    expect(links[3]).toMatchObject({ reason: 'auth_required' });
    expect(links.filter((l) => l.type === 'repo-file').map((l) => (l as { path: string }).path)).toEqual([
      'docs/plans/x.md', 'specs/intent.md', 'server/specs/a.md',
    ]);
  });
});

describe('extractDocLinks: unreachable / foreign links', () => {
  it('flags drive, Jira/Confluence shapes on any host and unsupported plan links; ignores badges', () => {
    const links = extractDocLinks(
      [
        'https://drive.google.com/file/d/abc/view',
        'https://jira.acme.io/browse/PROJ-123',
        'https://acme.io/wiki/spaces/X',
        'https://example.com/design/overview',
        '[the plan](https://example.com/p/1)',
        'https://img.shields.io/badge/build-passing.svg',
        'https://ci.example.com/run/42',
      ].join(' '),
      20,
    );
    expect(links.map((l) => [l.type, (l as { reason?: string }).reason])).toEqual([
      ['unavailable', 'auth_required'],
      ['unavailable', 'auth_required'],
      ['unavailable', 'auth_required'],
      ['unavailable', 'unsupported_link'],
      ['unavailable', 'unsupported_link'],
    ]);
  });
  it('same-owner blob stays github-blob; foreign owner is fetched anonymously via raw URL', () => {
    const text = 'https://github.com/O/r/blob/main/a.md https://github.com/other/x/blob/v1/docs/b.md';
    const [own, foreign] = extractDocLinks(text, 5, 'o');
    expect(own).toMatchObject({ type: 'github-blob', owner: 'O', repo: 'r' });
    expect(foreign).toEqual({ type: 'fetch', url: 'https://raw.githubusercontent.com/other/x/v1/docs/b.md' });
  });
});

describe('redactRef / deriveConfidence / toIntentDto', () => {
  it('drops query strings', () => {
    expect(redactRef('https://notion.so/a/b?token=x#h')).toBe('notion.so/a/b');
  });
  it('confidence is low for empty body or unavailable source', () => {
    const used = [{ kind: 'pr_title' as const, ref: 't', status: 'used' as const }];
    expect(deriveConfidence('body', used)).toBe('high');
    expect(deriveConfidence('  ', used)).toBe('low');
    expect(deriveConfidence('b', [...used, { kind: 'issue', ref: '#1', status: 'unavailable' }])).toBe('low');
  });
  it('confidence is low when a source was truncated', () => {
    expect(deriveConfidence('b', [{ kind: 'doc', ref: 'p.md', status: 'used', reason: 'truncated' }])).toBe('low');
  });
  it('stale when head sha moved', () => {
    const row = {
      prId: 'p', intent: 'i', inScope: [], outOfScope: [], riskAreas: [], headSha: 'a',
      confidence: 'high', sources: [], provider: null, model: null, detectedAt: new Date(0),
    } as Parameters<typeof toIntentDto>[0];
    expect(toIntentDto(row, 'a').stale).toBe(false);
    expect(toIntentDto(row, 'b').stale).toBe(true);
  });
});
