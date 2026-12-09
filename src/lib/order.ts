/** Fractional index so a task can be inserted between two neighbors without renumbering. */
export function orderBetween(before: number | null, after: number | null): number {
  if (before == null && after == null) return 1000;
  if (before == null) return (after as number) - 1000;
  if (after == null) return before + 1000;
  return (before + after) / 2;
}
