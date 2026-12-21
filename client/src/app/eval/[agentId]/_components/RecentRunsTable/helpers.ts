/** Toggle an id in the selection (order of selection kept). */
export const toggleId = (ids: string[], id: string): string[] =>
  ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

/** Compare needs exactly two runs (AC-37). */
export const canCompare = (ids: string[]) => ids.length === 2;
