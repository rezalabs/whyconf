import { describe, expect, it } from 'vitest';
import { buildConfiguration, formatSettingValue, groupWarnings } from './configText';
import { computeConfiguration } from './compute';
import { settingDocUrl } from './sources';
import type { TuningInput } from './types';

const TODAY = new Date('2026-11-01T00:00:00Z');

const INPUT: TuningInput = {
  version: 18,
  os: 'linux',
  workload: 'oltp',
  ramMb: 65_536,
  cpus: 16,
  connections: 500,
  storage: 'nvme',
  dbSize: 'mid',
  buildFeatures: true,
};

const result = computeConfiguration(INPUT, { today: TODAY });

describe('postgresql.conf output', () => {
  const { text, rows } = buildConfiguration(result, { format: 'conf', includeWarnings: false });

  it('starts with a header that names the server', () => {
    expect(text.split('\n')[0]).toBe('# whyconf starting configuration');
    expect(text).toContain('# PostgreSQL 18 on Linux, 16 vCPU, 64GB RAM');
  });

  it('includes the memory and connection settings', () => {
    expect(text).toContain('shared_buffers = 16GB');
    expect(text).toContain('work_mem = 32MB');
    expect(text).toContain('# needs free disk space');
  });

  it('aligns notes after the widest setting line', () => {
    const noted = text.split('\n').filter((line) => line.includes('# restart required'));
    expect(noted[0]).toMatch(/^max_connections = 500 + # restart required$/);
    expect(new Set(noted.map((line) => line.indexOf('#'))).size).toBe(1);
    expect(rows[0]?.code).toBe('max_connections = 500');
  });

  it('puts warnings on top only when requested', () => {
    const full = buildConfiguration(result, { format: 'conf', includeWarnings: true }).text;
    expect(full.startsWith('# WARNING (may prevent startup)')).toBe(true);
    expect(text).not.toContain('WARNING');
  });

  it('can be limited to chosen settings', () => {
    const only = new Set(['work_mem'] as const);
    const limited = buildConfiguration(result, { format: 'conf', includeWarnings: false, only });
    expect(limited.rows.map((row) => row.setting.key)).toEqual(['work_mem']);
    expect(limited.text).not.toContain('shared_buffers =');
  });
});

describe('ALTER SYSTEM output', () => {
  it('quotes values and uses SQL comments', () => {
    const { text } = buildConfiguration(result, { format: 'alter', includeWarnings: false });
    expect(text.split('\n')[0]).toBe('-- whyconf starting configuration');
    expect(text).toContain("ALTER SYSTEM SET shared_buffers = '16GB';");
    expect(text).toContain('-- restart required');
  });
});

describe('Docker Compose output', () => {
  const { text } = buildConfiguration(result, { format: 'docker', includeWarnings: true });

  it('passes settings as server flags and sizes shared memory', () => {
    expect(text).toContain('    image: postgres:18');
    expect(text).toContain('      - --shared_buffers=16GB');
    expect(text).toMatch(/shm_size: \d+mb/);
  });

  it('leaves out io_uring, which the default container profile blocks', () => {
    expect(text).not.toContain('--io_method');
  });
});

describe('output invariants', () => {
  it('keeps the setting order stable', () => {
    expect(result.settings.map((setting) => setting.key)).toEqual([
      'max_connections',
      'shared_buffers',
      'effective_cache_size',
      'maintenance_work_mem',
      'random_page_cost',
      'effective_io_concurrency',
      'maintenance_io_concurrency',
      'work_mem',
      'jit',
      'wal_compression',
      'autovacuum_max_workers',
      'autovacuum_work_mem',
      'autovacuum_vacuum_cost_limit',
      'io_method',
      'min_wal_size',
      'max_wal_size',
      'max_worker_processes',
      'max_parallel_workers_per_gather',
      'max_parallel_workers',
      'max_parallel_maintenance_workers',
    ]);
  });

  it('gives every setting a rationale and at least one source', () => {
    for (const setting of result.settings) {
      expect(setting.rationale.length).toBeGreaterThan(20);
      expect(setting.sources.length).toBeGreaterThan(0);
    }
  });

  it('links each setting to version-specific documentation', () => {
    for (const setting of result.settings) {
      const url = settingDocUrl(setting.key, 18);
      expect(url).toContain('/docs/18/runtime-config-');
      expect(url).toContain(`#GUC-${setting.key.toUpperCase().replaceAll('_', '-')}`);
    }
  });

  it('formats memory settings in whole units and leaves other values plain', () => {
    const shared = result.settings.find((setting) => setting.key === 'shared_buffers');
    const connects = result.settings.find((setting) => setting.key === 'max_connections');
    expect(shared && formatSettingValue(shared)).toBe('16GB');
    expect(connects && formatSettingValue(connects)).toBe('500');
  });

  it('groups warnings in startup, memory, note order', () => {
    const groups = groupWarnings([
      { level: 'note', text: 'note' },
      { level: 'memory', text: 'memory' },
      { level: 'startup', text: 'startup' },
    ]);
    expect(groups.map((group) => group.level)).toEqual(['startup', 'memory', 'note']);
  });

  it('exports a low-headroom warning when the worst case fits narrowly', () => {
    const low = computeConfiguration(
      { ...INPUT, ramMb: 8_192, cpus: 4, connections: 21, workload: 'web' },
      { today: TODAY },
    );
    const { text: exported } = buildConfiguration(low, {
      format: 'conf',
      includeWarnings: true,
    });
    expect(exported).toContain('# WARNING (memory risk)');
    expect(exported).toContain('64MB (1%)');
    expect(exported).toContain('20% headroom target');
  });
});
