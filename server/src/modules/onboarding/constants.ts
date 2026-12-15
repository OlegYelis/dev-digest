import { z } from 'zod';
import type { OnboardingFile, OnboardingSectionKind } from '@devdigest/shared';

/** Fixed section order; titles are written by the server (the LLM title is ignored). */
export const SECTION_KINDS: readonly OnboardingSectionKind[] = [
  'architecture',
  'critical_paths',
  'local_run',
  'reading_path',
  'first_tasks',
];
export const SECTION_TITLES: Record<OnboardingSectionKind, string> = {
  architecture: 'Architecture overview',
  critical_paths: 'Critical paths',
  local_run: 'How to run locally',
  reading_path: 'Guided reading path',
  first_tasks: 'First tasks',
};

/** Facts caps (NFR-1). `promptTokens` bounds the whole facts prompt. */
export const CAPS = {
  structure: 200,
  routes: 100,
  scripts: 50,
  readme: 4000,
  reading: 10,
  critical: 15,
  promptTokens: 12_000,
} as const;
/** Script bodies are cut here (inference). */
export const SCRIPT_CMD_MAX = 200;
/** Checkout walk cap (Recommendation 1); a capped walk is reported as truncated. */
export const WALK_MAX_ENTRIES = 50_000;
/** Build/vendor dirs the checkout walk skips on top of `.git`/`node_modules`. */
export const ONBOARDING_SKIP_DIRS: ReadonlySet<string> = new Set([
  'dist',
  'build',
  '.next',
  'coverage',
  'out',
  'clones',
]);
/** One parse-repair re-prompt (Q-11); the service enforces the timeout itself. */
export const LLM_MAX_REPAIRS = 1;
export const LLM_TIMEOUT_MS = 60_000;

/** Static patterns only: names/args come from repo or LLM text, never into a RegExp. */
export const SCRIPT_NAME_RE = /^[\w:.-]+$/;
export const ARG_RE = /^[\w@%+=:,./-]+$/;
export const PACKAGE_MANAGERS: ReadonlySet<string> = new Set(['npm', 'pnpm', 'yarn', 'bun']);

export const KNOWN_FRAMEWORKS: readonly string[] = [
  'next', 'react', 'vue', 'svelte', '@angular/core', 'express', 'fastify', '@nestjs/core',
  'koa', 'hono', 'vite', 'drizzle-orm', 'prisma', '@prisma/client', 'typeorm', 'mongoose',
  'vitest', 'jest', 'playwright', '@playwright/test', 'tailwindcss',
];
/** Lockfile → package manager, in precedence order (A8). */
export const LOCKFILES: readonly (readonly [string, PackageManager])[] = [
  ['pnpm-lock.yaml', 'pnpm'],
  ['yarn.lock', 'yarn'],
  ['bun.lockb', 'bun'],
  ['bun.lock', 'bun'],
];
export const COMPOSE_RE = /^(docker-compose[^/]*|compose[^/]*)\.ya?ml$/;

export const NEEDS_LLM = 'Task suggestions need the LLM step; this tour was built from facts only.';
export const NO_RUN_SCRIPTS = 'No run scripts detected.';

export type PackageManager = 'npm' | 'pnpm' | 'yarn' | 'bun';

export interface PackageFacts {
  /** '' = repository root. */
  dir: string;
  pm: PackageManager;
  scripts: { name: string; cmd: string }[];
}

/** Everything collected without an LLM; the input of the prompt and the skeleton. */
export interface OnboardingFacts {
  extCounts: [string, number][];
  frameworks: string[];
  structure: { dir: string; files: number }[];
  packages: PackageFacts[];
  compose: string[];
  hasEnvExample: boolean;
  /** AC-20: README* paths at the root or a package root (presence). */
  readmes: string[];
  readme: string | null;
  routes: { file: string; endpoint: string }[];
  readingPath: OnboardingFile[];
  criticalPaths: string[];
  /** The checkout walk hit `WALK_MAX_ENTRIES`. */
  walkTruncated: boolean;
}

/** AC-27: whether the import graph can feed the two graph sections. */
export interface GraphInfo {
  usable: boolean;
  /** Index reason shown when unusable (`flag_off`, `no_data`, `index_failed`…). */
  reason: string | null;
}

/** LLM output. `kind` is a plain string so unknown/duplicate kinds are dropped by the merge (A5). */
export const OnboardingNarrative = z.object({
  sections: z.array(
    z.object({
      kind: z.string(),
      title: z.string().nullish(),
      body: z.string(),
      diagram: z.string().nullish(),
      links: z.array(z.object({ label: z.string(), path: z.string() })).default([]),
      items: z.array(z.object({ path: z.string(), note: z.string() })).default([]),
      commands: z.array(z.string()).default([]),
    }),
  ),
});
export type OnboardingNarrative = z.infer<typeof OnboardingNarrative>;
