import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startPg, dockerAvailable, type PgFixture } from './helpers/pg.js';
import { seed } from '../src/db/seed.js';
import * as t from '../src/db/schema.js';
import { getRunTrace } from '../src/modules/reviews/repository/run.repo.js';

const hasDocker = await dockerAvailable();
const d = hasDocker ? describe : describe.skip;

const LEGACY_VALID = {
  config: { agent: 'a', model: 'm' },
  stats: { duration_ms: 1, tokens_in: 1, tokens_out: 1, findings: 0, grounding: '0/0' },
  prompt_assembly: { system: 's', user: 'u' },
  tool_calls: [],
  raw_output: '',
  memory_pulled: [],
  specs_read: ['specs/a.md'],
  log: [],
};

/** Traces persisted before `specs_missing` existed must still read back with `specs_missing: []`. */
d('getRunTrace legacy rows (Testcontainers pg)', () => {
  let pg: PgFixture;
  let workspaceId: string;

  beforeAll(async () => {
    pg = await startPg();
    await seed(pg.handle.db);
    const [ws] = await pg.handle.db.select().from(t.workspaces).limit(1);
    workspaceId = ws!.id;
  });
  afterAll(async () => {
    await pg?.stop();
  });

  async function store(trace: unknown): Promise<string> {
    const [run] = await pg.handle.db.insert(t.agentRuns).values({ workspaceId }).returning();
    await pg.handle.db.insert(t.runTraces).values({ runId: run!.id, trace });
    return run!.id;
  }

  it('FM13: a valid trace without specs_missing reads back with []', async () => {
    const got = await getRunTrace(pg.handle.db, await store(LEGACY_VALID));
    expect(got?.specs_missing).toEqual([]);
    expect(got?.specs_read).toEqual(['specs/a.md']);
  });

  it('FM13: a trace that fails the schema still reads back with [] via the raw fallback', async () => {
    const broken = { ...LEGACY_VALID, stats: { duration_ms: 'not-a-number' } };
    const got = await getRunTrace(pg.handle.db, await store(broken));
    expect(got?.specs_missing).toEqual([]);
    expect(got?.specs_read).toEqual(['specs/a.md']);
  });

  it('keeps a stored specs_missing list', async () => {
    const got = await getRunTrace(pg.handle.db, await store({ ...LEGACY_VALID, specs_missing: ['specs/gone.md'] }));
    expect(got?.specs_missing).toEqual(['specs/gone.md']);
  });
});
