import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { Onboarding } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { OnboardingService } from './service.js';

/**
 * Onboarding tour.
 *   GET  /repos/:repoId/onboarding           → stored tour | 404 (never generates)
 *   POST /repos/:repoId/onboarding/generate  → generates synchronously (≤ 1 LLM call), stores, returns
 *                                              404 | 409 no_checkout | 409 in_progress
 */
const Params = z.object({ repoId: z.string().uuid() });

export default async function onboardingRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new OnboardingService(app.container); // once per plugin: owns the in-flight set

  app.get(
    '/repos/:repoId/onboarding',
    { schema: { params: Params, response: { 200: Onboarding } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.get(workspaceId, req.params.repoId);
    },
  );

  app.post(
    '/repos/:repoId/onboarding/generate',
    { schema: { params: Params, response: { 200: Onboarding } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.generate(workspaceId, req.params.repoId, req.log);
    },
  );
}
