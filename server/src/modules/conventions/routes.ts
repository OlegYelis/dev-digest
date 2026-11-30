import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { ConventionsService } from './service.js';

/**
 * Conventions module (extractor → candidates → user curates → Skill via POST /skills).
 *   GET    /repos/:id/conventions          → { candidates, sample_files, scanned_at, status, progress, error }
 *   POST   /repos/:id/conventions/extract  → 202; (re-)scan runs as a background job and
 *                                             replaces the repo's candidates when done
 *   PATCH  /conventions/:id                → edit rule / accept toggle
 *   DELETE /conventions/:id                → reject (removes the candidate)
 */

const UpdateConventionBody = z
  .object({
    rule: z.string().trim().min(1).max(2000).optional(),
    accepted: z.boolean().optional(),
  })
  .refine((b) => b.rule !== undefined || b.accepted !== undefined, 'nothing to update');

export default async function conventionsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new ConventionsService(app.container);

  app.get('/repos/:id/conventions', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.list(workspaceId, req.params.id);
  });

  app.post('/repos/:id/conventions/extract', { schema: { params: IdParams } }, async (req, reply) => {
    const { workspaceId } = await getContext(app.container, req);
    const scan = await service.startExtract(workspaceId, req.params.id);
    reply.status(202);
    return scan;
  });

  app.patch(
    '/conventions/:id',
    { schema: { params: IdParams, body: UpdateConventionBody } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.update(workspaceId, req.params.id, req.body);
    },
  );

  app.delete('/conventions/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    await service.remove(workspaceId, req.params.id);
    return { ok: true };
  });
}
