import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { AppError } from '../../platform/errors.js';

/** Download a small public file (skill import by URL). */
export type UrlFetcher = (url: string, maxBytes: number) => Promise<{ filename: string; bytes: Uint8Array }>;

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;

const bad = (msg: string) => new AppError('invalid_import', msg, 400);

// Loopback, private, link-local (cloud metadata), CGNAT, multicast, reserved.
const blocked = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(net, prefix, 'ipv4');
for (const [net, prefix] of [['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
  blocked.addSubnet(net, prefix, 'ipv6');
}

export function isPublicAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1];
  if (mapped) return isPublicAddress(mapped);
  const family = isIP(ip) === 6 ? 'ipv6' : 'ipv4';
  return !blocked.check(ip, family);
}

/** github.com/<o>/<r>/blob/<ref>/<path> → the raw file, so a copied browser URL just works. */
export function toRawUrl(url: URL): URL {
  const m = /^\/([^/]+)\/([^/]+)\/blob\/(.+)$/.exec(url.pathname);
  return url.hostname === 'github.com' && m
    ? new URL(`https://raw.githubusercontent.com/${m[1]}/${m[2]}/${m[3]}`)
    : url;
}

// shortcut: DNS is resolved here and again by fetch (rebinding window), pin the IP with an undici Agent if this ever runs multi-tenant
async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw bad('Only http(s) URLs can be imported');
  if (url.username || url.password) throw bad('URLs with credentials are not allowed');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [host] : (await lookup(host, { all: true }).catch(() => [])).map((a) => a.address);
  if (addrs.length === 0) throw bad(`Cannot resolve ${host}`);
  if (!addrs.every(isPublicAddress)) throw bad('URLs pointing to local or private networks are not allowed');
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > maxBytes) throw bad(`The file is larger than ${Math.round(maxBytes / 1024)} KB`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export const fetchPublicUrl: UrlFetcher = async (raw, maxBytes) => {
  let url: URL;
  try {
    url = toRawUrl(new URL(raw));
  } catch {
    throw bad('Not a valid URL');
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) }).catch((e) => {
      throw bad(`Could not fetch the URL: ${e instanceof Error ? e.message : String(e)}`);
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      url = new URL(location, url); // every hop is re-checked above
      continue;
    }
    if (!res.ok || !res.body) throw bad(`The URL returned HTTP ${res.status}`);
    const filename = decodeURIComponent(url.pathname.split('/').pop() ?? '') || 'SKILL.md';
    return { filename, bytes: await readCapped(res, maxBytes) };
  }
  throw bad('Too many redirects');
};
