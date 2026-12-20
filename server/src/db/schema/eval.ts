import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  doublePrecision,
  primaryKey,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { workspaces } from './core';
import { pullRequests } from './pulls';
import { findings } from './reviews';
import { agents } from './agents';

// ============================================================ Eval / Conformance / Compose

export const evalCases = pgTable(
  'eval_cases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    name: text('name').notNull(),
    inputDiff: text('input_diff'),
    inputFiles: jsonb('input_files'),
    inputMeta: jsonb('input_meta'),
    expectedOutput: jsonb('expected_output'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    revision: integer('revision').notNull().default(1),
    /** Finding this case was drafted from (also mirrored in input_meta); indexed for the AC-5 lookup. */
    sourceFindingId: uuid('source_finding_id').references(() => findings.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('eval_cases_owner_idx').on(t.workspaceId, t.ownerKind, t.ownerId),
    index('eval_cases_source_finding_idx').on(t.sourceFindingId),
  ],
);

/** Per-owner case-set version; bumped (upsert) in the same transaction as every case write. */
export const evalDatasets = pgTable(
  'eval_datasets',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    version: integer('version').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.ownerKind, t.ownerId] })],
);

export const evalSuiteRuns = pgTable(
  'eval_suite_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    ownerKind: text('owner_kind', { enum: ['skill', 'agent'] }).notNull(),
    ownerId: uuid('owner_id').notNull(),
    scope: text('scope', { enum: ['full', 'case'] }).notNull(),
    /** Set only for scope 'case'; deliberately no FK (the case may be deleted later). */
    caseId: uuid('case_id'),
    status: text('status', { enum: ['queued', 'running', 'completed', 'partial', 'failed'] }).notNull(),
    error: text('error'),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    agentId: uuid('agent_id').references(() => agents.id, { onDelete: 'set null' }),
    agentVersion: integer('agent_version').notNull(),
    skillVersion: integer('skill_version'),
    provider: text('provider').notNull(),
    model: text('model').notNull(),
    configSnapshot: jsonb('config_snapshot').notNull(),
    datasetVersion: integer('dataset_version').notNull(),
    recall: doublePrecision('recall'),
    precision: doublePrecision('precision'),
    citationAccuracy: doublePrecision('citation_accuracy'),
    invalidCitations: integer('invalid_citations').notNull().default(0),
    unlabeled: integer('unlabeled').notNull().default(0),
    casesPassed: integer('cases_passed').notNull().default(0),
    casesTotal: integer('cases_total').notNull().default(0),
    errored: integer('errored').notNull().default(0),
    durationMs: integer('duration_ms'),
    costUsd: doublePrecision('cost_usd'),
  },
  (t) => [
    check(
      'eval_suite_runs_metrics_check',
      sql`(${t.recall} is null or ${t.recall} between 0 and 1) and (${t.precision} is null or ${t.precision} between 0 and 1) and (${t.citationAccuracy} is null or ${t.citationAccuracy} between 0 and 1)`,
    ),
    check('eval_suite_runs_scope_case_check', sql`(${t.scope} = 'case') = (${t.caseId} is not null)`),
    index('eval_suite_runs_owner_idx').on(t.ownerKind, t.ownerId, t.startedAt.desc()),
    index('eval_suite_runs_ws_idx').on(t.workspaceId, t.startedAt.desc()),
    // AC-23: at most one active full run per owner.
    uniqueIndex('eval_suite_runs_active_full_uq')
      .on(t.ownerKind, t.ownerId)
      .where(sql`${t.scope} = 'full' and ${t.status} in ('queued','running')`),
  ],
);

export const evalRuns = pgTable(
  'eval_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => evalSuiteRuns.id, { onDelete: 'cascade' }),
    caseId: uuid('case_id').references(() => evalCases.id, { onDelete: 'set null' }),
    // Snapshot of the case at run time (P-1): results survive case edits/deletes.
    caseName: text('case_name').notNull(),
    caseRevision: integer('case_revision').notNull(),
    inputDiff: text('input_diff').notNull(),
    inputMeta: jsonb('input_meta'),
    expectedOutput: jsonb('expected_output').notNull(),
    status: text('status', { enum: ['pending', 'passed', 'failed', 'errored'] }).notNull().default('pending'),
    error: text('error'),
    keptCount: integer('kept_count'),
    unlabeled: integer('unlabeled'),
    ranAt: timestamp('ran_at', { withTimezone: true }).defaultNow().notNull(),
    actualOutput: jsonb('actual_output'),
    pass: boolean('pass'),
    recall: doublePrecision('recall'),
    precision: doublePrecision('precision'),
    citationAccuracy: doublePrecision('citation_accuracy'),
    durationMs: integer('duration_ms'),
    costUsd: doublePrecision('cost_usd'),
  },
  (t) => [
    index('eval_runs_run_idx').on(t.runId),
    index('eval_runs_case_idx').on(t.caseId, t.ranAt.desc()),
  ],
);

export const conformanceChecks = pgTable('conformance_checks', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  specId: text('spec_id').notNull(),
  completenessPct: doublePrecision('completeness_pct'),
  items: jsonb('items'),
});

export const composedReviews = pgTable('composed_reviews', {
  id: uuid('id').primaryKey().defaultRandom(),
  prId: uuid('pr_id')
    .notNull()
    .references(() => pullRequests.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  verdict: text('verdict'),
  postedAt: timestamp('posted_at', { withTimezone: true }),
  githubReviewId: text('github_review_id'),
});
