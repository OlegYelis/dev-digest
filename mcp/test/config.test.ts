import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('config', () => {
  it('defaults and strips trailing slash', () => {
    expect(loadConfig({}).apiUrl).toBe('http://127.0.0.1:3001');
    expect(loadConfig({ DEVDIGEST_API_URL: 'http://h:1///' }).apiUrl).toBe('http://h:1');
  });
  it('rejects invalid / non-http', () => {
    expect(() => loadConfig({ DEVDIGEST_API_URL: 'nope' })).toThrow(/not a valid URL/);
    expect(() => loadConfig({ DEVDIGEST_API_URL: 'file:///x' })).toThrow(/http/);
  });
});
