import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import type { ReviewRecord } from '@devdigest/shared';
import { clip, fail, NOTE, ok, pickFindings } from '../format.js';
import { waitForRun, type WaitOptions } from '../wait.js';
import {
  agentNotFound,
  guard,
  HintError,
  reviewFailed,
  resolvePull,
  type Deps,
} from './common.js';
import { agent, pr, repo } from './inputs.js';

export const RUNNING_HINT =
  'Review still running. Call get_findings with this run_id in a minute; do not start another run.';

export function registerRunAgent(server: McpServer, deps: Deps, wait: WaitOptions = {}) {
  server.registerTool(
    'run_agent_on_pr',
    {
      title: 'Run DevDigest review on a PR',
      description:
        'Run one DevDigest AI reviewer agent on an imported pull request, wait up to 110s, and return ' +
        'its verdict and findings. Starts a paid LLM run: do not call again for the same PR while one is running.',
      inputSchema: z.object({ repo, pr, agent }),
      annotations: {
        title: 'Run DevDigest review on a PR',
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    ({ repo: fullName, pr: number, agent: agentId }, ctx) =>
      guard(deps, async () => {
        const { api } = deps;
        const signal = ctx.mcpReq.signal;

        // Validate everything that is free before the one paid call.
        if (!(await api.agents(signal)).some((a) => a.id === agentId)) {
          throw new HintError(agentNotFound(agentId, 'Call list_agents for valid ids.'));
        }
        const pull = await resolvePull(api, fullName, number, signal);
        const { runs } = await api.startReview(pull.pr_id, agentId, signal);
        const runId = runs[0]?.run_id;
        if (!runId) throw new HintError('DevDigest did not return a run id. Check the run in the UI.');

        const result = await waitForRun(api, pull.pr_id, runId, { ...wait, signal });
        if (result.state === 'timeout' || result.state === 'aborted') {
          return ok({ status: 'running', run_id: runId, hint: RUNNING_HINT });
        }
        if (result.state === 'failed') return fail(reviewFailed(result.run.error));
        if (result.state === 'cancelled') return fail('Review was cancelled in the UI.');

        // The run row flips to done around when the review row lands; allow a short lag.
        let review: ReviewRecord | undefined;
        for (let i = 0; i < 3 && !review; i++) {
          if (i > 0) await (wait.sleep ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms))))(1000, signal);
          review = (await api.reviews(pull.pr_id, signal)).find(
            (r) => r.run_id === runId && r.kind === 'review',
          );
        }
        if (!review) return ok({ status: 'running', run_id: runId, hint: RUNNING_HINT });

        return ok({
          status: 'done',
          pr: `${fullName}#${number}`,
          agent: review.agent_name ?? agentId,
          run_id: runId,
          verdict: review.verdict,
          score: review.score,
          summary: clip(review.summary, 500),
          ...pickFindings(review, { minSeverity: 'SUGGESTION', limit: 30, detailed: false }),
          note: NOTE,
        });
      }),
  );
}
