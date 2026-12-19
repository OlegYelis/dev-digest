import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ContextEditInput, ContextPaths } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { ProjectContextService } from './service.js';

const RepoParams = z.object({ repoId: z.string().uuid() });
// Path rules and limits are enforced by the service (400), not here (422).
const PathQuery = z.object({ path: z.string() });

/**
 * Project Context: Markdown docs of a repo checkout (DevDigest-side edits only) and
 * their attachment to agents/skills.
 *   GET    /repos/:repoId/context          → list docs
 *   POST   /repos/:repoId/context/reindex  → rescan
 *   GET/PUT/DELETE /repos/:repoId/context/doc → read / save edit / discard edit
 *   GET/PUT /agents/:id/context, /skills/:id/context → attached paths
 */
export default async function contextRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new ProjectContextService({ db: container.db, config: container.config });
  const ws = async (req: Parameters<typeof getContext>[1]) => (await getContext(container, req)).workspaceId;

  app.get('/repos/:repoId/context', { schema: { params: RepoParams } }, async (req) =>
    service.list(await ws(req), req.params.repoId),
  );

  app.post('/repos/:repoId/context/reindex', { schema: { params: RepoParams } }, async (req) =>
    service.reindex(await ws(req), req.params.repoId),
  );

  app.get('/repos/:repoId/context/doc', { schema: { params: RepoParams, querystring: PathQuery } }, async (req) =>
    service.readDoc(await ws(req), req.params.repoId, req.query.path),
  );

  app.put('/repos/:repoId/context/doc', { schema: { params: RepoParams, body: ContextEditInput } }, async (req) =>
    service.saveEdit(await ws(req), req.params.repoId, req.body.path, req.body.content),
  );

  app.delete(
    '/repos/:repoId/context/doc',
    { schema: { params: RepoParams, querystring: PathQuery } },
    async (req) => {
      const workspaceId = await ws(req);
      await service.discardEdit(workspaceId, req.params.repoId, req.query.path);
      return service.readDoc(workspaceId, req.params.repoId, req.query.path);
    },
  );

  app.get('/agents/:id/context', { schema: { params: IdParams } }, async (req) =>
    service.getAgentPaths(await ws(req), req.params.id),
  );
  app.put('/agents/:id/context', { schema: { params: IdParams, body: ContextPaths } }, async (req) =>
    service.setAgentPaths(await ws(req), req.params.id, req.body.paths),
  );
  app.get('/skills/:id/context', { schema: { params: IdParams } }, async (req) =>
    service.getSkillPaths(await ws(req), req.params.id),
  );
  app.put('/skills/:id/context', { schema: { params: IdParams, body: ContextPaths } }, async (req) =>
    service.setSkillPaths(await ws(req), req.params.id, req.body.paths),
  );
}
