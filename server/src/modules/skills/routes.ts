import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { SkillSource, SkillType } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { SkillsService } from './service.js';
import { IMPORT_BODY_LIMIT } from './constants.js';

/**
 * Skills module.
 *   GET    /skills                               → list (+ agents, pull/accept rate)
 *   GET    /skills/:id                           → one skill
 *   POST   /skills                               → create (writes v1)
 *   PUT    /skills/:id                           → update (body change → new version)
 *   DELETE /skills/:id                           → delete (links/versions cascade)
 *   GET    /skills/:id/versions                  → history, newest first
 *   POST   /skills/:id/versions/:version/restore → old body as a new version
 *   GET    /skills/:id/stats                     → 30-day stats
 *   POST   /skills/import/preview                → parse .md/.zip, stores nothing
 *   POST   /skills/import/url                    → fetch .md/.zip by URL + parse, stores nothing
 */

const Name = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'name must be kebab-case');
const Description = z.string().min(1).max(500);
const Body = z.string().min(1).max(20_000);
const Message = z.string().max(200).optional();

const CreateSkillBody = z.object({
  name: Name,
  description: Description,
  type: SkillType,
  body: Body,
  source: SkillSource.optional(),
  enabled: z.boolean().optional(),
  message: Message,
  evidence_files: z.array(z.string().min(1).max(500)).max(100).optional(),
});

const UpdateSkillBody = z.object({
  name: Name.optional(),
  description: Description.optional(),
  type: SkillType.optional(),
  body: Body.optional(),
  enabled: z.boolean().optional(),
  message: Message,
});

const VersionParams = z.object({
  id: z.string().uuid(),
  version: z.coerce.number().int().positive(),
});

const ImportPreviewBody = z.object({
  filename: z.string().min(1).max(255),
  // Size is bounded by the route bodyLimit; the decoded 1 MB limit is checked in the service.
  content_base64: z.string().min(1),
});

const ImportUrlBody = z.object({ url: z.string().url().max(2048) });

export default async function skillsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new SkillsService(app.container);

  app.get('/skills', async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.list(workspaceId);
  });

  app.get('/skills/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.get(workspaceId, req.params.id);
  });

  app.post('/skills', { schema: { body: CreateSkillBody } }, async (req, reply) => {
    const { workspaceId } = await getContext(app.container, req);
    const skill = await service.create(workspaceId, req.body);
    reply.status(201);
    return skill;
  });

  app.put('/skills/:id', { schema: { params: IdParams, body: UpdateSkillBody } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.update(workspaceId, req.params.id, req.body);
  });

  app.delete('/skills/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    await service.delete(workspaceId, req.params.id);
    return { ok: true };
  });

  app.get('/skills/:id/versions', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.listVersions(workspaceId, req.params.id);
  });

  app.post(
    '/skills/:id/versions/:version/restore',
    { schema: { params: VersionParams } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.restore(workspaceId, req.params.id, req.params.version);
    },
  );

  app.get('/skills/:id/stats', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.stats(workspaceId, req.params.id);
  });

  app.post(
    '/skills/import/preview',
    { bodyLimit: IMPORT_BODY_LIMIT, schema: { body: ImportPreviewBody } },
    async (req) => {
      await getContext(app.container, req);
      return service.previewImport(req.body.filename, req.body.content_base64);
    },
  );

  app.post('/skills/import/url', { schema: { body: ImportUrlBody } }, async (req) => {
    await getContext(app.container, req);
    return service.previewImportUrl(req.body.url);
  });
}
