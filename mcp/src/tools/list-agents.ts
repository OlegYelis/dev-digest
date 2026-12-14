import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { clip, ok } from '../format.js';
import { guard, type Deps } from './common.js';
import { READ } from './inputs.js';

export function registerListAgents(server: McpServer, deps: Deps) {
  server.registerTool(
    'list_agents',
    {
      title: 'List DevDigest review agents',
      description:
        'List the AI reviewer agents configured in DevDigest (id, name, model, enabled). ' +
        'Call this first to get a valid agent id for run_agent_on_pr or get_findings.',
      inputSchema: z.object({}),
      annotations: { title: 'List DevDigest review agents', ...READ },
    },
    (_args, ctx) =>
      guard(deps, async () => {
        const agents = await deps.api.agents(ctx.mcpReq.signal);
        return ok({
          agents: agents.map((a) => ({
            id: a.id,
            name: a.name,
            description: clip(a.description, 200),
            model: a.model,
            enabled: a.enabled,
          })),
        });
      }),
  );
}
