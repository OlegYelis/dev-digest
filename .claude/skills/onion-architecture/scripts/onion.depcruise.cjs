/**
 * Onion Architecture rules for server/ + reviewer-core/ (see ../references/rings.md).
 * Run via ./check.sh (cwd = server/). Paths are relative to server/.
 * Old violations live in server/.onion-known-violations.json (baseline) — new ones fail.
 */
const DOMAIN = '^(src/vendor/shared/|\\.\\./reviewer-core/src/)';
const INFRA_PKGS = 'node_modules/(fastify|@fastify|fastify-[^/]+|drizzle-orm|postgres|octokit|@octokit|simple-git|openai|@anthropic-ai|@vscode/ripgrep|@ast-grep|dependency-cruiser|js-tiktoken|p-queue)/';

module.exports = {
  forbidden: [
    {
      name: 'domain-is-pure',
      severity: 'error',
      comment: 'Domain core (shared contracts, reviewer-core) depends only on zod and itself. I/O goes through ports injected from outside.',
      from: { path: DOMAIN },
      to: { path: ['^src/(modules|adapters|platform|db)/', INFRA_PKGS] },
    },
    {
      name: 'domain-no-node-io',
      severity: 'error',
      comment: 'Domain core must not touch fs/net/process — wrap it in an adapter behind a port.',
      from: { path: DOMAIN },
      to: { dependencyTypes: ['core'], path: '^(fs|node:fs|fs/promises|node:fs/promises|child_process|node:child_process|net|node:net|http|node:http|https|node:https)$' },
    },
    {
      name: 'application-no-infra',
      severity: 'error',
      comment: 'Services/helpers talk to ports and their repository, never to Drizzle, db/, concrete adapters or Fastify.',
      from: {
        path: '^src/modules/[^/]+/',
        pathNot: ['^src/modules/_shared/', '/routes\\.ts$', '/repository(\\.ts$|/)'],
      },
      to: { path: ['^src/db/', '^src/adapters/', 'node_modules/(drizzle-orm|postgres|fastify|@fastify)/'] },
    },
    {
      name: 'routes-go-through-service',
      severity: 'error',
      comment: 'Routes parse input, call their service, map the result. No repository, db or adapter access.',
      from: { path: '^src/modules/[^/]+/routes\\.ts$' },
      to: { path: ['^src/db/', '^src/adapters/', '/repository(\\.ts$|/)', 'node_modules/(drizzle-orm|postgres)/'] },
    },
    {
      name: 'repository-no-presentation',
      severity: 'error',
      comment: 'Repositories are persistence only: no Fastify, no external adapters.',
      from: { path: '^src/modules/[^/]+/repository(\\.ts$|/)' },
      to: { path: ['^src/adapters/', 'node_modules/(fastify|@fastify)/'] },
    },
    {
      name: 'no-cross-module-internals',
      severity: 'error',
      comment: 'A module never imports another module\'s files; go through container.* (agentsRepo, reviewRepo, repoIntel).',
      from: { path: '^src/modules/([^/]+)/', pathNot: '^src/modules/index\\.ts$' },
      to: { path: '^src/modules/', pathNot: ['^src/modules/$1/', '^src/modules/_shared/'] },
    },
    {
      name: 'adapters-no-modules',
      severity: 'error',
      comment: 'Adapters implement ports from @devdigest/shared; they know nothing about modules.',
      from: { path: '^src/adapters/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'platform-no-modules',
      severity: 'error',
      comment: 'Only the composition root (platform/container.ts) may reference modules.',
      from: { path: '^src/platform/', pathNot: '^src/platform/container\\.ts$' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'no-circular',
      severity: 'warn',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: ['(^|/)clones/', '\\.test\\.ts$', '(^|/)db/migrations/', '(^|/)dist/'] },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.js'], conditionNames: ['import', 'require', 'node', 'default'] },
  },
};
