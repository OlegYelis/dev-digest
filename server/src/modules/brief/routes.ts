import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { PrBriefRecord } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { BriefService } from './service.js';

/**
 * brief module.
 *   GET  /pulls/:id/brief → the cached PR brief (null when none)
 *   POST /pulls/:id/brief → generate (or regenerate) it: one LLM call
 */
export default async function briefRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new BriefService(container);

  app.get('/pulls/:id/brief', { schema: { params: IdParams } }, async (req): Promise<PrBriefRecord | null> => {
    const { workspaceId } = await getContext(container, req);
    return service.get(workspaceId, req.params.id, req.log);
  });

  // One LLM call per request → same tight limit as the review trigger.
  app.post(
    '/pulls/:id/brief',
    { schema: { params: IdParams }, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req): Promise<PrBriefRecord> => {
      const { workspaceId } = await getContext(container, req);
      return service.generate(workspaceId, req.params.id, req.log);
    },
  );
}
