import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { BlastRadius } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { BlastService } from './service.js';

/** GET /pulls/:id/blast → blast radius of a PR, read from the repo-intel index. */
export default async function blastRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new BlastService(container);

  app.get('/pulls/:id/blast', { schema: { params: IdParams } }, async (req): Promise<BlastRadius> => {
    const { workspaceId } = await getContext(container, req);
    const { blast, repoId, files } = await service.get(workspaceId, req.params.id);
    req.log.info(
      {
        prId: req.params.id,
        repoId,
        files,
        symbols: blast.stats.symbols,
        callers: blast.stats.callers,
        degraded: blast.degraded ?? false,
        reason: blast.reason,
      },
      'blast radius read from repo-intel index',
    );
    return blast;
  });
}
