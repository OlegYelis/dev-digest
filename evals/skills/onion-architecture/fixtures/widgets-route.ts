// server/src/modules/widgets/routes.ts
import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { widgets } from "../../db/schema.js";

export async function widgetRoutes(app: FastifyInstance) {
  app.get("/widgets/:id", async (req, reply) => {
    const { id } = z.object({ id: z.string() }).parse(req.params);
    const [row] = await app.container.db.select().from(widgets).where(eq(widgets.id, id));
    if (!row) return reply.code(404).send({ error: "not_found" });
    return row;
  });
}
