import type { BlastRadius, DownstreamImpact } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';

/** Facade result type, derived from the container (no import from modules/repo-intel). */
export type BlastResult = Awaited<ReturnType<Container['repoIntel']['getBlastRadius']>>;

const uniqSorted = (xs: string[]): string[] => [...new Set(xs)].sort();
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Pure mapping BlastResult → BlastRadius. `r.callers` arrive sorted by rank DESC,
 * so symbols are ordered by first appearance there. Full index: endpoints/crons
 * come only from the kept callers' files (D1). Degraded: per-symbol arrays are
 * empty and the flat endpoint count goes to stats only (D2). `indexSha` (the commit
 * the index was built from) is attached only on a full index, never degraded.
 */
export function toBlastRadius(r: BlastResult, indexSha?: string): BlastRadius {
  const degraded = r.degraded === true;
  const names = [...new Set(r.callers.map((c) => c.viaSymbol))];

  const downstream: DownstreamImpact[] = names.map((symbol) => {
    const own = r.callers.filter((c) => c.viaSymbol === symbol);
    const factsOf = (file: string) => r.factsByFile?.[file];
    return {
      symbol,
      callers: own.map((c) => ({
        name: c.symbol,
        file: c.file,
        line: c.line,
        ...(degraded
          ? {}
          : { endpoints: factsOf(c.file)?.endpoints ?? [], crons: factsOf(c.file)?.crons ?? [] }),
      })),
      endpoints_affected: degraded ? [] : uniqSorted(own.flatMap((c) => factsOf(c.file)?.endpoints ?? [])),
      crons_affected: degraded ? [] : uniqSorted(own.flatMap((c) => factsOf(c.file)?.crons ?? [])),
    };
  });

  const stats = {
    symbols: r.changedSymbols.length,
    callers: downstream.reduce((n, d) => n + d.callers.length, 0),
    endpoints: degraded
      ? r.impactedEndpoints.length
      : new Set(downstream.flatMap((d) => d.endpoints_affected)).size,
    crons: degraded ? 0 : new Set(downstream.flatMap((d) => d.crons_affected)).size,
  };

  const reason = r.reason ?? 'no_data';
  const summary =
    `${plural(stats.symbols, 'changed symbol')}, ${plural(stats.callers, 'caller')}, ` +
    `${plural(stats.endpoints, 'endpoint')}, ${plural(stats.crons, 'cron')}` +
    (degraded ? ` (index degraded: ${reason})` : '');

  return {
    changed_symbols: r.changedSymbols.map((s) => ({ name: s.name, file: s.file, kind: s.kind })),
    downstream,
    summary,
    stats,
    ...(degraded ? { degraded: true, reason } : indexSha ? { index_sha: indexSha } : {}),
  };
}
