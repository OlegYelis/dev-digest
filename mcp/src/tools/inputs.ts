import { z } from 'zod';

export const repo = z
  .string()
  .regex(/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/)
  .max(200)
  .describe("GitHub repo as 'owner/name', already imported in DevDigest");
export const pr = z.number().int().positive().describe('Pull request number');
export const agent = z.string().uuid().describe('Agent id from list_agents');
export const responseFormat = z
  .enum(['concise', 'detailed'])
  .default('concise')
  .describe('concise: titles and locations; detailed: adds rationale and suggestion');

export const READ = { readOnlyHint: true, openWorldHint: false } as const;
