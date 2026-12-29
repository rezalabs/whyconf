import type { MemoryBudget } from './types';

export type RegionKey = 'sb' | 'work' | 'maint' | 'os' | 'over';

/** Squares that stand for the installed RAM. */
export const MAP_CELLS = 256;
/** Squares drawn past the end of RAM before the overflow is only described. */
const MAX_OVERFLOW_CELLS = 128;

/**
 * Splits the installed RAM into squares. Used regions keep at least one square,
 * the last region takes the rounding remainder, and demand beyond the installed
 * RAM is returned as an `over` region.
 */
export function mapRegions(
  budget: MemoryBudget,
  mode: 'sustained' | 'worst',
): { key: RegionKey; cells: number }[] {
  const workMb =
    mode === 'worst'
      ? budget.worstCaseMb - budget.sharedBuffersMb - budget.maintenanceReserveMb
      : budget.workMemCommittedMb;
  const demand: [RegionKey, number][] = [
    ['sb', budget.sharedBuffersMb],
    ['maint', budget.maintenanceReserveMb],
    ['work', workMb],
  ];

  let free = MAP_CELLS;
  const regions = demand.map(([key, mb]) => {
    const wanted = Math.max(1, Math.round((mb / budget.totalMb) * MAP_CELLS));
    const cells = Math.min(free, wanted);
    free -= cells;
    return { key, cells };
  });

  const overMb = demand.reduce((sum, [, mb]) => sum + mb, 0) - budget.totalMb;
  const over =
    overMb > 0
      ? Math.min(MAX_OVERFLOW_CELLS, Math.max(1, Math.round((overMb / budget.totalMb) * MAP_CELLS)))
      : 0;
  return [
    ...regions,
    { key: 'os' as const, cells: free },
    { key: 'over' as const, cells: over },
  ].filter((region) => region.cells > 0);
}
