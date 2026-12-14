import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import type { ReviewRecord } from '@devdigest/shared';
import { clip, fail, latestPerAgent, NOTE, ok, pickFindings, realReviews } from '../format.js';
import {
  agentNotFound,
  guard,
  HintError,
  reviewFailed,
  resolvePull,
  type Deps,
} from './common.js';
import { RUNNING_HINT } from './run-agent.js';
import { agent, pr, READ, repo, responseFormat } from './inputs.js';

const MAX_RUNS = 20;

export function registerGetFindings(server: McpServer, deps: Deps) {
  server.registerTool(
    'get_findings',
    {
      title: 'Get DevDigest review findings',
      description:
        'Get the verdict and findings of completed DevDigest reviews for a pull request: latest review per agent, ' +
        'or one agent / one run_id; all_runs returns the run history (newest first). Read-only; use after run_agent_on_pr.',
      inputSchema: z.object({
        repo,
        pr,
        agent: agent.optional(),
        run_id: z.string().uuid().optional().describe('run_id returned by run_agent_on_pr'),
        all_runs: z
          .boolean()
          .default(false)
          .describe(`Return every completed review run, newest first (max ${MAX_RUNS}), not just the latest per agent. Ignored with run_id`),
        min_severity: z
          .enum(['CRITICAL', 'WARNING', 'SUGGESTION'])
          .default('SUGGESTION')
          .describe('Lowest severity to include'),
        limit: z.number().int().min(1).max(100).default(30).describe('Max findings per review'),
        response_format: responseFormat,
      }),
      annotations: { title: 'Get DevDigest review findings', ...READ },
    },
    (args, ctx) =>
      guard(deps, async () => {
        const { api } = deps;
        const signal = ctx.mcpReq.signal;
        const { repo: fullName, pr: number, agent: agentId, run_id, all_runs } = args;

        if (agentId && !(await api.agents(signal)).some((a) => a.id === agentId)) {
          throw new HintError(agentNotFound(agentId, 'Call list_agents.'));
        }
        const pull = await resolvePull(api, fullName, number, signal);

        if (run_id) {
          const run = (await api.runs(pull.pr_id, signal)).find((r) => r.run_id === run_id);
          if (!run) {
            throw new HintError(`Run ${run_id} not found for this PR. Call get_findings without run_id.`);
          }
          if (run.status === 'running') return ok({ status: 'running', run_id, hint: RUNNING_HINT });
          if (run.status === 'failed') return fail(reviewFailed(run.error));
          if (run.status === 'cancelled') return fail('Review was cancelled in the UI.');
        }

        const all = await api.reviews(pull.pr_id, signal);
        let reviews: ReviewRecord[] = run_id
          ? realReviews(all).filter((r) => r.run_id === run_id)
          : all_runs
            ? realReviews(all)
            : latestPerAgent(all);
        if (agentId) reviews = reviews.filter((r) => r.agent_id === agentId);
        // shortcut: history capped at MAX_RUNS reviews, add paging if longer histories are needed
        if (all_runs && !run_id) reviews = reviews.slice(0, MAX_RUNS);

        if (reviews.length === 0) {
          return ok({ reviews: [], hint: 'No completed review yet. Call run_agent_on_pr.' });
        }
        const opts = {
          minSeverity: args.min_severity,
          limit: args.limit,
          detailed: args.response_format === 'detailed',
        };
        return ok({
          pr: `${fullName}#${number}`,
          reviews: reviews.map((r) => ({
            agent: r.agent_name ?? null,
            agent_id: r.agent_id,
            run_id: r.run_id,
            verdict: r.verdict,
            score: r.score,
            created_at: r.created_at,
            summary: clip(r.summary, 500),
            ...pickFindings(r, opts),
          })),
          note: NOTE,
        });
      }),
  );
}
