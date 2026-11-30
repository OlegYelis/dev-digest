import { describe, it, expect } from 'vitest';
import { fetchPublicUrl, isPublicAddress, toRawUrl } from '../src/adapters/http/url-fetcher.js';

describe('url-fetcher (skill import by URL)', () => {
  it('blocks loopback, private, link-local and mapped-private addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
      expect(isPublicAddress(ip), ip).toBe(false);
    }
    for (const ip of ['140.82.112.3', '185.199.108.133', '2606:50c0:8000::154']) expect(isPublicAddress(ip), ip).toBe(true);
  });

  it('rewrites GitHub blob links to raw', () => {
    expect(toRawUrl(new URL('https://github.com/o/r/blob/main/skills/a/SKILL.md')).href).toBe(
      'https://raw.githubusercontent.com/o/r/main/skills/a/SKILL.md',
    );
    expect(toRawUrl(new URL('https://example.com/a.md')).href).toBe('https://example.com/a.md');
  });

  it('rejects non-http schemes, credentials and private hosts before any request', async () => {
    await expect(fetchPublicUrl('file:///etc/passwd', 1024)).rejects.toThrow(/http/);
    await expect(fetchPublicUrl('https://u:p@example.com/a.md', 1024)).rejects.toThrow(/credentials/);
    await expect(fetchPublicUrl('http://127.0.0.1:3001/skills', 1024)).rejects.toThrow(/private/);
    await expect(fetchPublicUrl('http://[::1]/x', 1024)).rejects.toThrow(/private/);
  });
});
