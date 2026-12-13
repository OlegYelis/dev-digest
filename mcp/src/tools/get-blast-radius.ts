import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { clip, NOTE, ok } from '../format.js';
import { guard, resolvePull, type Deps } from './common.js';
import { pr, READ, repo } from './inputs.js';

export function registerGetBlastRadius(server: McpServer, deps: Deps) {
  server.registerTool(
    'get_blast_radius',
    {
      title: 'Get PR blast radius',
      description:
        'Impact map of a pull request: changed symbols, their callers, impacted endpoints and crons, with counts. ' +
        'Read-only; PR must be imported in DevDigest.',
      inputSchema: z.object({ repo, pr }),
      annotations: { title: 'Get PR blast radius', ...READ },
    },
    ({ repo: fullName, pr: number }, ctx) =>
      guard(deps, async () => {
        const signal = ctx.mcpReq.signal;
        const pull = await resolvePull(deps.api, fullName, number, signal);
        const blast = await deps.api.blastRadius(pull.pr_id, signal);
        return ok({ repo: fullName, pr: number, ...clipBlast(blast), note: NOTE });
      }),
  );
}

/** Repo-derived strings (names, paths, routes) reach the client LLM: redact + cap like the sibling tools. */
const MAX = 300;
type Blast = Awaited<ReturnType<Deps['api']['blastRadius']>>;
export function clipBlast(b: Blast): Blast {
  const c = (s: string) => clip(s, MAX);
  return {
    ...b,
    changed_symbols: b.changed_symbols.map((s) => ({ ...s, name: c(s.name), file: c(s.file), kind: c(s.kind) })),
    downstream: b.downstream.map((d) => ({
      ...d,
      symbol: c(d.symbol),
      callers: d.callers.map((k) => ({
        ...k,
        name: c(k.name),
        file: c(k.file),
        ...(k.endpoints && { endpoints: k.endpoints.map(c) }),
        ...(k.crons && { crons: k.crons.map(c) }),
      })),
      endpoints_affected: d.endpoints_affected.map(c),
      crons_affected: d.crons_affected.map(c),
    })),
    summary: c(b.summary),
  };
}
