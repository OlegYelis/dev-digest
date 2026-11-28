// node --test .claude/skills/pr-self-review/scripts/self-review.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { chunk, isGithubWrite, routeFiles, secretFiles, unroutedSkills, vendorDrift } from './self-review.mjs';

const skillsFor = (file, opts) => Object.keys(routeFiles([file], opts).buckets).sort();

test('FE files go to FE skills + shared', () => {
  assert.deepEqual(skillsFor('client/src/app/agents/page.tsx'), [
    'frontend-ui-architecture', 'next-best-practices', 'react-best-practices', 'security', 'typescript-expert',
  ]);
  assert.deepEqual(skillsFor('client/src/app/x/_components/A/A.test.tsx'), ['frontend-ui-architecture', 'react-testing-library', 'typescript-expert']);
  assert.deepEqual(skillsFor('client/src/vendor/ui/button.tsx'), []);
});

test('BE files go to BE skills + shared', () => {
  assert.deepEqual(skillsFor('server/src/modules/agents/routes.ts'), ['fastify-best-practices', 'onion-architecture', 'security', 'typescript-expert']);
  assert.deepEqual(skillsFor('server/src/modules/reviews/repository/run.repo.ts'), ['drizzle-orm-patterns', 'onion-architecture', 'security', 'typescript-expert']);
  assert.deepEqual(skillsFor('server/src/db/schema/agents.ts'), ['drizzle-orm-patterns', 'onion-architecture', 'postgresql-table-design', 'security', 'typescript-expert']);
  assert.deepEqual(skillsFor('server/src/vendor/shared/contracts/findings.ts'), ['onion-architecture', 'security', 'typescript-expert', 'zod']);
});

test('zod is routed by content, migrations are ignored, other files are unrouted', () => {
  const opts = { readFile: () => "import { z } from 'zod';" };
  assert.ok(skillsFor('server/src/modules/agents/service.ts', opts).includes('zod'));
  const r = routeFiles(['server/src/db/migrations/0001.sql', 'README.md', 'scripts/dev.sh']);
  assert.deepEqual(r.unroutedFiles, ['scripts/dev.sh']);
});

test('--only and --skill narrow the run', () => {
  const files = ['client/src/app/page.tsx', 'server/src/app.ts'];
  assert.deepEqual(Object.keys(routeFiles(files, { only: 'be' }).buckets).sort(), ['fastify-best-practices', 'onion-architecture', 'security', 'typescript-expert']);
  assert.deepEqual(Object.keys(routeFiles(files, { skill: 'security' }).buckets), ['security']);
});

test('chunk respects file and line limits', () => {
  const files = Array.from({ length: 20 }, (_, i) => `f${i}`);
  assert.deepEqual(chunk(files, () => 1).map((c) => c.length), [15, 5]);
  assert.deepEqual(chunk(['a', 'b', 'c'], () => 1000).map((c) => c.length), [1, 1, 1]);
  assert.deepEqual(chunk(['huge'], () => 99999), [['huge']]);
});

test('deterministic checks', () => {
  assert.deepEqual(vendorDrift(['server/src/vendor/shared/a.ts', 'client/src/vendor/shared/a.ts']), []);
  assert.equal(vendorDrift(['client/src/vendor/shared/contracts/b.ts']).length, 1);
  assert.deepEqual(secretFiles(['server/.env', 'client/.env.local', 'server/.env.example', 'a.pem']), ['server/.env', 'client/.env.local', 'a.pem']);
  assert.deepEqual(unroutedSkills(['security', 'mermaid-diagram', 'new-skill']), ['new-skill']);
});

test('gate matches GitHub writes only', () => {
  const bash = (command) => isGithubWrite('Bash', { command });
  assert.ok(bash('git push -u origin lab-2/hw-2'));
  assert.ok(bash('git add . && git commit -m x && git push'));
  assert.ok(bash('git -C server push'));
  assert.ok(bash('gh pr create --fill'));
  assert.ok(bash('gh pr merge 12 --squash'));
  assert.ok(!bash('gh pr view 12'));
  assert.ok(!bash('git status'));
  assert.ok(!bash('git commit -m "prepare push"'));
  assert.ok(isGithubWrite('mcp__github__create_pull_request'));
  assert.ok(!isGithubWrite('mcp__github__get_pull_request'));
});
