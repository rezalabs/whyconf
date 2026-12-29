import { describe, expect, it } from 'vitest';
import { computeConfiguration } from './compute';
import {
  compareWithCurrent,
  currentSettingsQuery,
  parseCurrentConfig,
  safetyFindings,
} from './currentConfig';

const result = computeConfiguration({
  version: 18,
  os: 'linux',
  workload: 'web',
  ramMb: 16_384,
  cpus: 4,
  connections: null,
  storage: 'ssd',
  dbSize: 'mid',
  buildFeatures: false,
});

const status = (text: string, key: Parameters<ReturnType<typeof compareWithCurrent>['get']>[0]) =>
  compareWithCurrent(result, parseCurrentConfig(text)).get(key);

describe('reading the current configuration', () => {
  it('reads the output of its own query', () => {
    const current = parseCurrentConfig(
      '         ?column?\n---------------------------\n server_version = 16.4 (Debian 16.4-1)\n shared_buffers = 4GB\n(2 rows)\n',
    );
    expect(current.version).toBe(16);
    expect(current.entries.get('shared_buffers')?.value).toBe('4GB');
    expect(currentSettingsQuery(result)).toContain("'shared_buffers'");
  });

  it('reads postgresql.conf, skipping comments and keeping the last value', () => {
    const { entries } = parseCurrentConfig(
      "#work_mem = 1MB\nwork_mem = 4MB # old\nwork_mem '20MB'\n",
    );
    expect(entries.get('work_mem')?.value).toBe('20MB');
  });

  it('reads ALTER SYSTEM statements', () => {
    expect(status("ALTER SYSTEM SET jit TO 'off';", 'jit')?.status).toBe('same');
  });
});

describe('comparing values', () => {
  it('compares memory across units', () => {
    expect(status('shared_buffers = 4096MB', 'shared_buffers')?.status).toBe('same');
    expect(status('shared_buffers = 524288', 'shared_buffers')?.status).toBe('same');
    expect(status(' shared_buffers | 16384 | 8kB', 'shared_buffers')).toEqual({
      status: 'changed',
      current: '128MB',
    });
    expect(status('work_mem = 4096', 'work_mem')).toEqual({ status: 'changed', current: '4MB' });
  });

  it('compares numbers and booleans by meaning', () => {
    expect(status('random_page_cost = 1.10', 'random_page_cost')?.status).toBe('same');
    expect(status('jit = false', 'jit')?.status).toBe('same');
  });

  it('reports settings that were not pasted as unknown', () => {
    expect(status('work_mem = 4MB', 'jit')?.status).toBe('unknown');
  });

  it('flags durability settings that are off', () => {
    const found = safetyFindings(parseCurrentConfig('fsync = off\nautovacuum = on'));
    expect(found.map((item) => item.name)).toEqual(['fsync']);
  });
});
