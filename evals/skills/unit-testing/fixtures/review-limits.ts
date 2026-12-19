import { readFile } from 'node:fs/promises';
import path from 'node:path';

export interface ReviewLimits {
  maxFiles: number;
  maxDiffLines: number;
  ignore: string[];
}

export const DEFAULT_LIMITS: ReviewLimits = { maxFiles: 50, maxDiffLines: 3000, ignore: ['*.lock'] };

export function mergeLimits(base: ReviewLimits, override: Partial<ReviewLimits>): ReviewLimits {
  return {
    maxFiles: override.maxFiles ?? base.maxFiles,
    maxDiffLines: override.maxDiffLines ?? base.maxDiffLines,
    ignore: [...new Set([...base.ignore, ...(override.ignore ?? [])])],
  };
}

export async function loadReviewLimits(repoDir: string): Promise<ReviewLimits> {
  let fileOverride: Partial<ReviewLimits> = {};
  try {
    fileOverride = JSON.parse(await readFile(path.join(repoDir, '.devdigest.json'), 'utf8'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const merged = mergeLimits(DEFAULT_LIMITS, fileOverride);
  const envMax = process.env.DEVDIGEST_MAX_FILES;
  return envMax ? { ...merged, maxFiles: Number(envMax) } : merged;
}
