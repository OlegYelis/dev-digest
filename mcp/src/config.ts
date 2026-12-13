export interface Config {
  /** API base URL without trailing slash. */
  apiUrl: string;
}

export const DEFAULT_API_URL = 'http://127.0.0.1:3001';

/** Throws on an invalid DEVDIGEST_API_URL; index.ts turns that into exit 1 + stderr. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const raw = env['DEVDIGEST_API_URL']?.trim() || DEFAULT_API_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`DEVDIGEST_API_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`DEVDIGEST_API_URL must be http(s), got ${url.protocol}`);
  }
  return { apiUrl: raw.replace(/\/+$/, '') };
}
