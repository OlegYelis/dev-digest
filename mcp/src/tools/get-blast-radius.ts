import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { fail } from '../format.js';
import { pr, READ, repo } from './inputs.js';

/** Honest stub: never touches the API. */
export function registerGetBlastRadius(server: McpServer) {
  server.registerTool(
    'get_blast_radius',
    {
      title: 'Get PR blast radius (not yet available)',
      description:
        'Blast radius of a pull request: code that calls or depends on the changed code. ' +
        'Not implemented yet; returns an error. Use get_findings for now.',
      inputSchema: z.object({ repo, pr }),
      annotations: { title: 'Get PR blast radius', ...READ },
    },
    async () =>
      fail(
        'get_blast_radius is not implemented yet (planned: Blast Radius milestone). Use get_findings for review results.',
      ),
  );
}
