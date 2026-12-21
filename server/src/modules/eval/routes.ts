import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { EvalCaseInput, EvalOwnerKind, EvalRunStartInput } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { EvalService } from './service.js';
import { EVAL_CASE_BODY_LIMIT } from './constants.js';

// Loose name: an empty name must reach the service for a 400 `eval_case_invalid` with details.field, not a 422.
const CaseBody = EvalCaseInput.extend({ name: z.string() });
const CasesQuery = z.object({ owner_kind: EvalOwnerKind, owner_id: z.string().uuid() });
// Unknown windows fall back to 30 in the service.
const DaysQuery = z.object({ days: z.coerce.number().int().optional().default(30) });

/**
 * eval module.
 *   GET/POST/PUT/DELETE /eval-cases[/:id]      → cases of an agent or skill
 *   GET  /findings/:id/eval-case-draft         → prefilled case (nothing persisted)
 *   POST /agents/:id/eval-runs, /skills/:id/eval-runs, /eval-runs/run-all → start runs (202)
 *   GET  /eval-runs/:id                        → run detail
 *   GET  /eval/dashboard[/agents/:id]          → dashboards
 */
export default async function evalRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const svc = (req: { log: FastifyInstance['log'] }) => new EvalService(container, req.log);

  app.get('/eval-cases', { schema: { querystring: CasesQuery } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).listCases(workspaceId, req.query.owner_kind, req.query.owner_id);
  });

  app.get('/eval-cases/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).getCase(workspaceId, req.params.id);
  });

  app.post(
    '/eval-cases',
    { schema: { body: CaseBody }, bodyLimit: EVAL_CASE_BODY_LIMIT },
    async (req, reply) => {
      const { workspaceId } = await getContext(container, req);
      const created = await svc(req).createCase(workspaceId, req.body);
      return reply.status(201).send(created);
    },
  );

  app.put(
    '/eval-cases/:id',
    { schema: { params: IdParams, body: CaseBody }, bodyLimit: EVAL_CASE_BODY_LIMIT },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return svc(req).updateCase(workspaceId, req.params.id, req.body);
    },
  );

  app.delete('/eval-cases/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).deleteCase(workspaceId, req.params.id);
  });

  app.get('/findings/:id/eval-case-draft', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).draftFromFinding(workspaceId, req.params.id);
  });

  for (const kind of ['agent', 'skill'] as const) {
    // Each run is a batch of LLM calls: tight limit.
    app.post(
      `/${kind}s/:id/eval-runs`,
      {
        schema: { params: IdParams, body: EvalRunStartInput.default({}) },
        config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
      },
      async (req, reply) => {
        const { workspaceId } = await getContext(container, req);
        const started = await svc(req).startRun(workspaceId, kind, req.params.id, req.body);
        return reply.status(202).send(started);
      },
    );
  }

  app.post('/eval-runs/run-all', { config: { rateLimit: { max: 3, timeWindow: '1 minute' } } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).runAll(workspaceId);
  });

  app.get('/eval-runs/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).getRun(workspaceId, req.params.id);
  });

  app.get('/eval/dashboard', async (req) => {
    const { workspaceId } = await getContext(container, req);
    return svc(req).workspaceDashboard(workspaceId);
  });

  app.get(
    '/eval/dashboard/agents/:id',
    { schema: { params: IdParams, querystring: DaysQuery } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return svc(req).agentDashboard(workspaceId, req.params.id, req.query.days);
    },
  );
}
