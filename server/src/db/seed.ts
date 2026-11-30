import 'dotenv/config';
import { createDb, type Db } from './client.js';
import * as t from './schema.js';
import { eq, and } from 'drizzle-orm';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { parseSkillMarkdown } from '../modules/skills/import.js';
import {
  GENERAL_REVIEWER_PROMPT,
  SECURITY_REVIEWER_PROMPT,
  PERFORMANCE_REVIEWER_PROMPT,
  TEST_QUALITY_REVIEWER_PROMPT,
} from './seed-prompts.js';

/** Default provider/model for the built-in reviewer agents. */
const DEFAULT_PROVIDER = 'openrouter' as const;
const DEFAULT_MODEL = 'deepseek/deepseek-v4-flash';

/**
 * Seed the starter's demo data. Idempotent: re-running upserts the default
 * workspace/user and the demo fixtures.
 *
 * Seeds: default workspace + system user + membership, default settings,
 * demo repo (acme/payments-api), PR #482 with files/commits, a sample review
 * with a few findings, and the four built-in agents (General + Security +
 * Test Quality + Performance), all on the default openrouter/deepseek-v4-flash
 * provider+model, plus the Test Quality Reviewer's three linked skills.
 *
 * Later milestones populate the other tables (conventions, memory, eval, …)
 * once their features are built — they start empty here.
 */

/** S13 — the Test Quality Reviewer's skills, linked in this order. */
const TEST_QUALITY_SKILLS: Array<{
  name: string;
  type: 'rubric' | 'convention';
  description: string;
  body: string;
}> = [
  {
    name: 'branch-coverage-gate',
    type: 'rubric',
    description: 'Flag every new or changed production branch that no test exercises.',
    body: `For every new or changed branch in production code, check that a test drives it:
- \`if\` / \`else\` arms, each \`switch\` case and the default
- early \`return\` / \`throw\` guards
- \`catch\` blocks and promise rejections
- ternaries and \`??\` / \`||\` fallbacks

For each branch:
1. Find the test in the diff that reaches it (an input that takes that path).
2. A test that only exercises the happy path does NOT cover the other arms.
3. No test reaches it → report a finding at the file:line of the BRANCH (not the
   test file), naming the condition and the input a test should use.

Do not flag branches in unchanged code or trivial logging-only branches.`,
  },
  {
    name: 'corner-case-checklist',
    type: 'rubric',
    description: 'Flag corner cases relevant to the changed code that the tests do not cover.',
    body: `For each changed function, check the tests cover the corner cases that apply:
- empty / \`null\` / \`undefined\` inputs and missing optional fields
- zero, negative and boundary numbers (off-by-one, max/min, limits)
- empty collections and single-element collections
- unicode, whitespace-only and very long strings
- duplicates in input
- concurrency and time (parallel calls, timezones, expiry boundaries)

Only flag a case when the changed code can actually receive that input. Cite the
file:line of the code that mishandles or does not guard it, and say which test is
missing. Do not demand every case for every function.`,
  },
  {
    name: 'mocking-discipline',
    type: 'convention',
    description: 'Flag tests whose mocks make them unable to fail or test nothing real.',
    body: `Flag a test when it:
- mocks the unit under test itself (or the module that contains it)
- asserts only on mock calls (\`toHaveBeenCalled*\`) and never on output or state
- mocks pure functions, value objects or simple data helpers
- stubs so many collaborators that the assertion would pass with a broken
  implementation

Mock only real boundaries: network, DB, clock, filesystem, LLM. Prefer asserting
on returned values and persisted state. Cite the file:line of the offending mock
or assertion and say what to assert instead.`,
  },
];

/** API Contract skills: bodies live in docs/demo/skills/<name>/SKILL.md (also importable by hand). */
const API_CONTRACT_SKILLS = ['breaking-change', 'response-schema', 'semver-discipline', 'deprecation-policy'];
const DEMO_SKILLS_DIR = new URL('../../../docs/demo/skills/', import.meta.url);

export const DEFAULT_WORKSPACE_NAME = 'default';
export const SYSTEM_USER_EMAIL = 'you@local';

export async function seed(db: Db): Promise<{ workspaceId: string; userId: string }> {
  // ---- workspace + user (no-auth defaults) ----
  let [ws] = await db
    .select()
    .from(t.workspaces)
    .where(eq(t.workspaces.name, DEFAULT_WORKSPACE_NAME));
  if (!ws) {
    [ws] = await db
      .insert(t.workspaces)
      .values({ name: DEFAULT_WORKSPACE_NAME })
      .returning();
  }
  const workspaceId = ws!.id;

  let [user] = await db.select().from(t.users).where(eq(t.users.email, SYSTEM_USER_EMAIL));
  if (!user) {
    [user] = await db
      .insert(t.users)
      .values({ email: SYSTEM_USER_EMAIL, name: 'You' })
      .returning();
  }
  const userId = user!.id;

  await db
    .insert(t.workspaceMembers)
    .values({ workspaceId, userId, role: 'owner' })
    .onConflictDoNothing();

  // ---- default settings ----
  const defaultSettings: Record<string, unknown> = {
    polling_interval_min: 5,
    theme: 'dark',
    density: 'regular',
    sync_to_folder: true,
  };
  for (const [key, value] of Object.entries(defaultSettings)) {
    await db
      .insert(t.settings)
      .values({ workspaceId, userId, key, value })
      .onConflictDoNothing();
  }

  // ---- demo repo (acme/payments-api) ----
  let [repo] = await db
    .select()
    .from(t.repos)
    .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.fullName, 'acme/payments-api')));
  if (!repo) {
    [repo] = await db
      .insert(t.repos)
      .values({
        workspaceId,
        owner: 'acme',
        name: 'payments-api',
        fullName: 'acme/payments-api',
        defaultBranch: 'main',
        clonePath: null,
        createdBy: userId,
      })
      .returning();
  }
  const repoId = repo!.id;

  // ---- PR #482 (rate limiting) ----
  let [pr] = await db
    .select()
    .from(t.pullRequests)
    .where(and(eq(t.pullRequests.repoId, repoId), eq(t.pullRequests.number, 482)));
  if (!pr) {
    [pr] = await db
      .insert(t.pullRequests)
      .values({
        workspaceId,
        repoId,
        number: 482,
        title: 'Add rate limiting to public API endpoints',
        author: 'marisa.koch',
        branch: 'feat/rate-limit-public',
        base: 'main',
        headSha: 'a1b2c3d4e5f6',
        additions: 247,
        deletions: 38,
        filesCount: 9,
        status: 'needs_review',
        body: 'Add rate limiting to public API endpoints to prevent abuse from unauthenticated clients.',
      })
      .returning();

    // pr_files (subset)
    await db.insert(t.prFiles).values([
      { prId: pr!.id, path: 'src/middleware/ratelimit.ts', additions: 84, deletions: 0 },
      { prId: pr!.id, path: 'src/api/public/webhooks.ts', additions: 31, deletions: 6 },
      { prId: pr!.id, path: 'src/config.ts', additions: 4, deletions: 0 },
      { prId: pr!.id, path: 'src/api/users.ts', additions: 7, deletions: 2 },
    ]);

    // pr_commits
    await db.insert(t.prCommits).values({
      prId: pr!.id,
      sha: 'a1b2c3d4e5f6',
      message: 'Add token-bucket rate limiter',
      author: 'marisa.koch',
    });

    // a sample review + findings so the PR shows results before the first run
    const [review] = await db
      .insert(t.reviews)
      .values({
        workspaceId,
        prId: pr!.id,
        kind: 'review',
        verdict: 'request_changes',
        summary:
          'Solid middleware approach, but a Stripe secret key is committed in plaintext and the user-list endpoint introduces an N+1 query under the new limiter.',
        score: 61,
        model: 'seed',
      })
      .returning();

    await db.insert(t.findings).values([
      {
        reviewId: review!.id,
        file: 'src/config.ts',
        startLine: 12,
        endLine: 12,
        severity: 'CRITICAL',
        category: 'security',
        title: 'Hardcoded Stripe secret key in commit',
        rationale: 'Line 12 contains a literal `sk_live_` Stripe secret key.',
        suggestion: 'Move to env var and rotate the key immediately.',
        confidence: 0.98,
      },
      {
        reviewId: review!.id,
        file: 'src/api/users.ts',
        startLine: 45,
        endLine: 52,
        severity: 'WARNING',
        category: 'perf',
        title: 'N+1 query in user list endpoint',
        rationale: 'Loop issues one query per user → N+1.',
        suggestion: 'Use a single IN query and group in memory.',
        confidence: 0.86,
      },
    ]);
  }

  // ---- built-in agents (the three starter presets) ----
  // Prompt bodies live in ./seed-prompts.ts (mirrored in docs/agent-prompts/*.md).
  const seedAgents: Array<typeof t.agents.$inferInsert> = [
    {
      workspaceId,
      name: 'General Reviewer',
      description: 'Reviews a PR diff for bugs, correctness, and clarity.',
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL,
      systemPrompt: GENERAL_REVIEWER_PROMPT,
      enabled: true,
      version: 1,
      createdBy: userId,
    },
    {
      workspaceId,
      name: 'Security Reviewer',
      description: 'Flags secrets, injection, SSRF and the lethal trifecta before merge.',
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL,
      systemPrompt: SECURITY_REVIEWER_PROMPT,
      enabled: true,
      version: 1,
      createdBy: userId,
    },
    {
      workspaceId,
      name: 'Test Quality Reviewer',
      description: 'Flags untested branches, missing edge cases, over-mocking and flaky tests.',
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL,
      systemPrompt: TEST_QUALITY_REVIEWER_PROMPT,
      enabled: true,
      version: 1,
      createdBy: userId,
    },
    {
      workspaceId,
      name: 'Performance Reviewer',
      description: 'Catches N+1 queries, missing indexes, and hot-path allocations.',
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL,
      systemPrompt: PERFORMANCE_REVIEWER_PROMPT,
      enabled: true,
      version: 1,
      createdBy: userId,
    },
  ];
  for (const a of seedAgents) {
    const [existing] = await db
      .select()
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.name, a.name)));
    if (!existing) await db.insert(t.agents).values(a);
  }

  // ---- Test Quality Reviewer's skills (S13), keyed by name ----
  const [tqAgent] = await db
    .select()
    .from(t.agents)
    .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.name, 'Test Quality Reviewer')));
  for (const [order, sk] of TEST_QUALITY_SKILLS.entries()) {
    let [skill] = await db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.name, sk.name)));
    if (!skill) {
      [skill] = await db
        .insert(t.skills)
        .values({ workspaceId, ...sk, source: 'manual', enabled: true, version: 1 })
        .returning();
      await db
        .insert(t.skillVersions)
        .values({ skillId: skill!.id, version: 1, body: sk.body, message: 'Initial version' })
        .onConflictDoNothing();
    }
    await db
      .insert(t.agentSkills)
      .values({ agentId: tqAgent!.id, skillId: skill!.id, order })
      .onConflictDoNothing();
  }

  // ---- API Contract skills, unlinked (no agent yet), keyed by name ----
  for (const name of API_CONTRACT_SKILLS) {
    const sk = parseSkillMarkdown(readFileSync(new URL(`${name}/SKILL.md`, DEMO_SKILLS_DIR), 'utf8'), name);
    const [existing] = await db
      .select()
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.name, sk.name)));
    if (existing) continue;
    const [skill] = await db
      .insert(t.skills)
      .values({ workspaceId, ...sk, source: 'manual', enabled: true, version: 1 })
      .returning();
    await db
      .insert(t.skillVersions)
      .values({ skillId: skill!.id, version: 1, body: sk.body, message: 'Initial version' })
      .onConflictDoNothing();
  }

  return { workspaceId, userId };
}

// CLI entrypoint
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const handle = createDb(url);
  seed(handle.db)
    .then(async (r) => {
      console.log('✓ seeded', r);
      await handle.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('✗ seed failed:', err);
      await handle.close();
      process.exit(1);
    });
}
