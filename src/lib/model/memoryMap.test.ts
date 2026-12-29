import { describe, expect, it } from 'vitest';
import { computeConfiguration } from './compute';
import { MAP_CELLS, mapRegions } from './memoryMap';

const budget = (ramMb: number, connections: number) =>
  computeConfiguration({
    version: 18,
    os: 'linux',
    workload: 'web',
    ramMb,
    cpus: 4,
    connections,
    storage: 'ssd',
    dbSize: 'mid',
    buildFeatures: false,
  }).budget;

const total = (regions: { key: string; cells: number }[]) =>
  regions.filter((item) => item.key !== 'over').reduce((sum, item) => sum + item.cells, 0);

describe('memory map', () => {
  it('always fills exactly the installed RAM', () => {
    for (const [ram, connections] of [
      [256, 20],
      [1_024, 500],
      [16_384, 200],
      [1_048_576, 5_000],
    ] as const) {
      for (const mode of ['sustained', 'worst'] as const) {
        expect(total(mapRegions(budget(ram, connections), mode))).toBe(MAP_CELLS);
      }
    }
  });

  it('draws demand beyond the installed RAM separately', () => {
    const over = (connections: number) =>
      mapRegions(budget(16_384, connections), 'worst').find((item) => item.key === 'over');
    expect(over(20)).toBeUndefined();
    expect(over(200)?.cells).toBeGreaterThan(0);
  });
});
