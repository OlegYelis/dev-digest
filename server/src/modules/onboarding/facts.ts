import { listContainedFiles, readContainedFile } from '../../platform/contained-read.js';
import {
  CAPS,
  COMPOSE_RE,
  ONBOARDING_SKIP_DIRS,
  WALK_MAX_ENTRIES,
  type OnboardingFacts,
  type PackageFacts,
} from './constants.js';
import { detectFrameworks, extensionCounts, parsePackageJson, pmFor, topLevelStructure } from './helpers.js';

/** Checkout-derived part of the facts (routes / ranks come from the index, later). */
export type CheckoutFacts = Pick<
  OnboardingFacts,
  'extCounts' | 'frameworks' | 'structure' | 'packages' | 'compose' | 'hasEnvExample' | 'readmes' | 'readme' | 'walkTruncated'
> & { fileSet: Set<string> };

/** One capped, sorted walk of the clone, then a few contained reads. Never throws on bad repo content. */
export async function collectCheckoutFacts(
  clonePath: string,
  maxEntries: number = WALK_MAX_ENTRIES,
): Promise<CheckoutFacts> {
  let walkTruncated = false;
  const files = await listContainedFiles(clonePath, {
    accept: () => true,
    maxEntries,
    skipDirs: ONBOARDING_SKIP_DIRS,
    onCapped: () => {
      walkTruncated = true;
    },
  });
  const paths = files.map((f) => f.path);
  const fileSet = new Set(paths);
  const base = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

  const packages: PackageFacts[] = [];
  const deps: string[] = [];
  for (const p of paths.filter((x) => base(x) === 'package.json')) {
    const text = await readContainedFile(clonePath, p);
    const parsed = text === null ? null : parsePackageJson(text);
    if (!parsed) continue;
    const dir = p === 'package.json' ? '' : p.slice(0, -'/package.json'.length);
    deps.push(...parsed.deps);
    packages.push({ dir, pm: pmFor(dir, fileSet), scripts: parsed.scripts });
  }

  const readmePath = paths.find((x) => !x.includes('/') && /^readme(\.|$)/i.test(x));
  const readmeText = readmePath ? await readContainedFile(clonePath, readmePath) : null;

  const pkgDirs = new Set(packages.map((x) => x.dir));
  const readmes = paths.filter((x) => /^readme(\.|$)/i.test(base(x)) && pkgDirs.has(x.includes('/') ? x.slice(0, x.lastIndexOf('/')) : ''));

  return {
    fileSet,
    extCounts: extensionCounts(paths),
    frameworks: detectFrameworks(deps),
    structure: topLevelStructure(paths),
    packages,
    compose: paths.filter((x) => COMPOSE_RE.test(base(x))),
    hasEnvExample: paths.some((x) => base(x) === '.env.example'),
    readmes: [...new Set(readmes.concat(readmePath ? [readmePath] : []))],
    readme:
      readmeText === null
        ? null
        : readmeText.length > CAPS.readme
          ? `${readmeText.slice(0, CAPS.readme)}\n[readme truncated]`
          : readmeText,
    walkTruncated,
  };
}
