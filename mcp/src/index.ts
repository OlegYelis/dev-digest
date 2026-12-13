import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createApi } from './api.js';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

// stdout is the protocol channel: all diagnostics go to stderr.
try {
  const { apiUrl } = loadConfig();
  const server = createServer({ api: createApi({ baseUrl: apiUrl }), apiUrl });
  await server.connect(new StdioServerTransport());
  process.stderr.write(`devdigest-mcp ready (api ${apiUrl})\n`);
} catch (err) {
  process.stderr.write(`devdigest-mcp failed to start: ${(err as Error).message}\n`);
  process.exit(1);
}
