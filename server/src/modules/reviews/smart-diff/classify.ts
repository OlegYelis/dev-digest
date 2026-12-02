import type { SmartDiffRole } from '@devdigest/shared';
import { SMART_DIFF_RULES } from '../constants.js';

/** Pure path → role mapping. Route-independent: also reusable as a pre-prompt filter. */
export function classifyFile(path: string): SmartDiffRole {
  for (const { role, re } of SMART_DIFF_RULES) {
    if (re.some((r) => r.test(path))) return role;
  }
  return 'core';
}
