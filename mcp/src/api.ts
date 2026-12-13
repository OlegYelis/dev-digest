import type {
  Agent,
  BlastRadius,
  ConventionScan,
  PullLookup,
  Repo,
  ReviewRecord,
  RunSummary,
} from '@devdigest/shared';

export type ApiErrorKind =
  | 'unreachable'
  | 'timeout'
  | 'aborted'
  | 'forbidden_host'
  | 'rate_limited'
  | 'not_found'
  | 'validation'
  | 'server_error'
  | 'bad_response';

export class ApiError extends Error {
  constructor(
    public readonly kind: ApiErrorKind,
    message: string,
    /** `error.code` from the API envelope, when present (e.g. repo_not_found). */
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface StartedRun {
  run_id: string;
  agent_id: string;
  agent_name: string;
}

export interface Api {
  agents(signal?: AbortSignal): Promise<Agent[]>;
  repos(signal?: AbortSignal): Promise<Repo[]>;
  lookup(repo: string, number: number, signal?: AbortSignal): Promise<PullLookup>;
  startReview(prId: string, agentId: string, signal?: AbortSignal): Promise<{ runs: StartedRun[] }>;
  runs(prId: string, signal?: AbortSignal): Promise<RunSummary[]>;
  reviews(prId: string, signal?: AbortSignal): Promise<ReviewRecord[]>;
  conventions(repoId: string, signal?: AbortSignal): Promise<ConventionScan>;
  blastRadius(prId: string, signal?: AbortSignal): Promise<BlastRadius>;
}

export interface ApiOptions {
  baseUrl: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

export function createApi({ baseUrl, fetch: fetchImpl = fetch, timeoutMs = 15_000 }: ApiOptions): Api {
  // The single HTTP funnel: the closed method list below is the whole write/read
  // surface of this package. Never sets an Origin header (the API treats it as a browser).
  async function request<T>(
    method: 'GET' | 'POST',
    path: string,
    signal?: AbortSignal,
    body?: unknown,
  ): Promise<T> {
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res: Response;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: {
          accept: 'application/json',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: combined,
      });
    } catch (err) {
      if (signal?.aborted) throw new ApiError('aborted', 'Request aborted');
      if (timeout.aborted) throw new ApiError('timeout', `DevDigest API timed out after ${timeoutMs}ms`);
      throw new ApiError('unreachable', (err as Error).message);
    }

    const text = await res.text().catch(() => '');
    let json: unknown;
    let parsed = false;
    try {
      json = JSON.parse(text);
      parsed = true;
    } catch {
      /* handled below */
    }
    const env = (json as { error?: { code?: string; message?: string } } | undefined)?.error;
    const msg = env?.message ?? `HTTP ${res.status}`;

    if (res.status === 403) throw new ApiError('forbidden_host', msg, env?.code);
    if (res.status === 429) throw new ApiError('rate_limited', msg, env?.code);
    if (res.status === 404) throw new ApiError('not_found', msg, env?.code);
    if (res.status === 400 || res.status === 422) throw new ApiError('validation', msg, env?.code);
    if (res.status >= 500) throw new ApiError('server_error', msg, env?.code);
    if (!res.ok) throw new ApiError('bad_response', msg, env?.code);
    if (!parsed) throw new ApiError('bad_response', 'DevDigest API returned non-JSON');
    return json as T;
  }

  const seg = encodeURIComponent;
  return {
    agents: (s) => request('GET', '/agents', s),
    repos: (s) => request('GET', '/repos', s),
    lookup: (repo, number, s) =>
      request('GET', `/pulls/lookup?repo=${seg(repo)}&number=${number}`, s),
    startReview: (prId, agentId, s) =>
      request('POST', `/pulls/${seg(prId)}/review`, s, { agentId }),
    runs: (prId, s) => request('GET', `/pulls/${seg(prId)}/runs`, s),
    reviews: (prId, s) => request('GET', `/pulls/${seg(prId)}/reviews`, s),
    conventions: (repoId, s) => request('GET', `/repos/${seg(repoId)}/conventions`, s),
    blastRadius: (prId, s) => request('GET', `/pulls/${seg(prId)}/blast`, s),
  };
}
