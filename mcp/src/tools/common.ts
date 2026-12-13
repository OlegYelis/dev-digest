import type { Api } from '../api.js';
import { ApiError } from '../api.js';
import { clip, fail, type ToolResult } from '../format.js';

export interface Deps {
  api: Api;
  apiUrl: string;
}

export const REVIEW_FAILED_HINT = 'Check provider keys in DevDigest Settings or the run in the UI.';
const UI = 'http://localhost:3000';

export const repoNotImported = (repo: string) =>
  `Repo ${repo} is not imported in DevDigest. Add it in the UI (${UI}).`;
export const prNotSynced = (repo: string, n: number) =>
  `PR #${n} is not synced for ${repo}. Open the repo in the DevDigest UI to sync PRs.`;
export const agentNotFound = (id: string, hint: string) => `Agent '${id}' not found. ${hint}`;
export const reviewFailed = (reason: string | null) =>
  `Review failed: ${clip(reason ?? 'unknown error', 300)}. ${REVIEW_FAILED_HINT}`;

/** Translate any thrown value into an `isError` result with a next step. */
export function toError(err: unknown, apiUrl: string): ToolResult {
  if (err instanceof ApiError) {
    switch (err.kind) {
      case 'unreachable':
      case 'timeout':
        return fail(
          `DevDigest API not reachable at ${apiUrl}. Start it with ./scripts/dev.sh (or set DEVDIGEST_API_URL).`,
        );
      case 'rate_limited':
        return fail('Rate limited by DevDigest API; wait a minute and retry.');
      case 'forbidden_host':
        return fail('DevDigest API rejected host; use http://127.0.0.1:3001.');
      case 'aborted':
        return fail('Request cancelled. Nothing else was changed.');
      default:
        return fail(
          `DevDigest API error (${err.code ?? err.kind}): ${clip(err.message, 200)}. Check the API logs or retry.`,
        );
    }
  }
  return fail(`Unexpected error: ${clip((err as Error)?.message ?? String(err), 200)}. Retry or check the MCP server stderr.`);
}

/** Resolve "owner/name" + number to a PR id; 404s become the documented hints. */
export async function resolvePull(api: Api, repo: string, number: number, signal?: AbortSignal) {
  try {
    return await api.lookup(repo, number, signal);
  } catch (err) {
    if (err instanceof ApiError && err.kind === 'not_found') {
      throw new HintError(err.code === 'repo_not_found' ? repoNotImported(repo) : prNotSynced(repo, number));
    }
    throw err;
  }
}

/** A known, user-actionable failure whose message is already final. */
export class HintError extends Error {}

export async function guard(deps: Deps, fn: () => Promise<ToolResult>): Promise<ToolResult> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof HintError) return fail(err.message);
    return toError(err, deps.apiUrl);
  }
}
