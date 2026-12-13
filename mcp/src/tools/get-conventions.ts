import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { clip, NOTE, ok } from '../format.js';
import { guard, HintError, repoNotImported, type Deps } from './common.js';
import { READ, repo, responseFormat } from './inputs.js';

export function registerGetConventions(server: McpServer, deps: Deps) {
  server.registerTool(
    'get_conventions',
    {
      title: 'Get repo coding conventions',
      description:
        "Get the repository's coding conventions extracted by DevDigest (rule, evidence file, confidence, accepted). " +
        'Use to follow house style when writing or reviewing code in that repo.',
      inputSchema: z.object({ repo, response_format: responseFormat }),
      annotations: { title: 'Get repo coding conventions', ...READ },
    },
    ({ repo: fullName, response_format }, ctx) =>
      guard(deps, async () => {
        const signal = ctx.mcpReq.signal;
        const found = (await deps.api.repos(signal)).find(
          (r) => r.full_name.toLowerCase() === fullName.toLowerCase(),
        );
        if (!found) throw new HintError(repoNotImported(fullName));
        const scan = await deps.api.conventions(found.id, signal);
        const detailed = response_format === 'detailed';
        const hint =
          scan.status === 'failed'
            ? `Last scan failed: ${clip(scan.error, 300)}. Retry 'Extract conventions' in the DevDigest UI.`
            : scan.status === 'running'
              ? 'A scan is in progress; call again in a minute.'
              : scan.scanned_at === null
                ? "Run 'Extract conventions' in the DevDigest UI."
                : undefined;
        return ok({
          repo: found.full_name,
          status: scan.status,
          scanned_at: scan.scanned_at,
          candidates: scan.candidates.map((c) => ({
            id: c.id,
            rule: clip(c.rule, 500),
            evidence_path: c.evidence_path,
            confidence: c.confidence,
            accepted: c.accepted,
            ...(detailed ? { evidence_snippet: clip(c.evidence_snippet, 1500) } : {}),
          })),
          note: NOTE,
          ...(hint ? { hint } : {}),
        });
      }),
  );
}
