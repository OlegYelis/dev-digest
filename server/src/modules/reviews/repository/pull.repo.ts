import { and, eq } from 'drizzle-orm';
import type { Db } from '../../../db/client.js';
import * as t from '../../../db/schema.js';
import type { Intent, IntentConfidence, IntentSource } from '@devdigest/shared';
import type { PullRow } from '../../../db/rows.js';

// ---- PR lookup (workspace-scoped) -----------------------------------------

export async function getPull(
  db: Db,
  workspaceId: string,
  prId: string,
): Promise<PullRow | undefined> {
  const [row] = await db
    .select()
    .from(t.pullRequests)
    .where(and(eq(t.pullRequests.workspaceId, workspaceId), eq(t.pullRequests.id, prId)));
  return row;
}

export async function getRepo(
  db: Db,
  repoId: string,
): Promise<typeof t.repos.$inferSelect | undefined> {
  const [row] = await db.select().from(t.repos).where(eq(t.repos.id, repoId));
  return row;
}

export async function getPrFiles(
  db: Db,
  prId: string,
): Promise<(typeof t.prFiles.$inferSelect)[]> {
  return db.select().from(t.prFiles).where(eq(t.prFiles.prId, prId));
}

/**
 * Record the commit a review just ran against, so the PR list can derive
 * `reviewed` vs `needs_review` (head moved since the last review) vs `stale`.
 */
export async function markReviewed(db: Db, prId: string, sha: string): Promise<void> {
  await db
    .update(t.pullRequests)
    .set({ lastReviewedSha: sha })
    .where(eq(t.pullRequests.id, prId));
}

// ---- intent ---------------------------------------------------------------

export type IntentRow = typeof t.prIntent.$inferSelect;

export type IntentUpsert = {
  intent: Intent;
  headSha: string;
  confidence: IntentConfidence;
  sources: IntentSource[];
  provider: string | null;
  model: string | null;
};

export async function upsertIntent(db: Db, prId: string, v: IntentUpsert): Promise<void> {
  const cols = {
    intent: v.intent.intent,
    inScope: v.intent.in_scope,
    outOfScope: v.intent.out_of_scope,
    riskAreas: v.intent.risk_areas,
    headSha: v.headSha,
    confidence: v.confidence,
    sources: v.sources,
    provider: v.provider,
    model: v.model,
    detectedAt: new Date(),
  };
  await db
    .insert(t.prIntent)
    .values({ prId, ...cols })
    .onConflictDoUpdate({ target: t.prIntent.prId, set: cols });
}

export async function getIntent(db: Db, prId: string): Promise<IntentRow | undefined> {
  const [row] = await db.select().from(t.prIntent).where(eq(t.prIntent.prId, prId));
  return row;
}
