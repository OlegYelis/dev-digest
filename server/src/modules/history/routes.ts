import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { PrHistory } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { HistoryService } from './service.js';

/** GET /pulls/:id/history → merged PRs that touched the same files (from GitHub). */
export default async function historyRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new HistoryService(container);

  app.get('/pulls/:id/history', { schema: { params: IdParams } }, async (req): Promise<PrHistory> => {
    const { workspaceId } = await getContext(container, req);
    return service.get(workspaceId, req.params.id, req.log);
  });
}
