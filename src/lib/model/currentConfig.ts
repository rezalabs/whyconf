import { formatMemory } from './format';
import { formatSettingValue } from './configText';
import type { SettingKey, TuningResult, TuningSetting } from './types';

/** Settings that put data at risk when they are off, whatever the hardware. */
const SAFETY_SETTINGS: Record<string, string> = {
  fsync: 'A crash or power loss can corrupt the whole cluster beyond repair.',
  full_page_writes: 'A crash during a page write can leave corrupted pages behind.',
  autovacuum:
    'Dead rows pile up, tables bloat, and transaction ID wraparound can stop writes entirely.',
};

/** Unit PostgreSQL assumes for a bare number, in kB. */
const BASE_UNIT_KB: Partial<Record<SettingKey, number>> = {
  shared_buffers: 8,
  effective_cache_size: 8,
  work_mem: 1,
  maintenance_work_mem: 1,
  autovacuum_work_mem: 1,
  min_wal_size: 1024,
  max_wal_size: 1024,
};

const UNIT_KB: Record<string, number> = {
  B: 1 / 1024,
  KB: 1,
  '8KB': 8,
  MB: 1024,
  '16MB': 16_384,
  GB: 1024 ** 2,
  TB: 1024 ** 3,
};

interface Entry {
  value: string;
  unit?: string;
}

export interface CurrentConfig {
  entries: ReadonlyMap<string, Entry>;
  version: number | null;
}

type ComparisonStatus = 'same' | 'changed' | 'unknown';

export interface Comparison {
  status: ComparisonStatus;
  current: string | null;
}

/** Query whose output `parseCurrentConfig` reads. */
export function currentSettingsQuery(result: TuningResult): string {
  const names = [
    'server_version',
    ...Object.keys(SAFETY_SETTINGS),
    ...result.settings.map((setting) => setting.key),
  ];
  return `SELECT name || ' = ' || current_setting(name)\nFROM pg_settings\nWHERE name IN ('${names.join("', '")}');`;
}

function unquote(value: string): string {
  return /^'.*'$/.test(value) ? value.slice(1, -1).replaceAll("''", "'") : value;
}

function parseLine(line: string): [string, Entry] | null {
  const text = line.trim();
  if (text === '' || text.startsWith('#') || text.startsWith('--')) return null;

  // psql's aligned pg_settings output: name | setting | unit
  if (text.includes('|')) {
    const [name, value, unit] = text.split('|').map((cell) => cell.trim());
    if (!name || !value || !/^[a-z_]+$/i.test(name) || name.toLowerCase() === 'name') return null;
    const hasUnit = unit && UNIT_KB[unit.toUpperCase()] !== undefined;
    return [name.toLowerCase(), hasUnit ? { value, unit } : { value }];
  }

  const match =
    /^(?:ALTER\s+SYSTEM\s+SET\s+)?([a-z_]+)\s*(?:=|\s+TO\s+|\s)\s*('(?:[^']|'')*'|[^#;]*)/i.exec(
      text,
    );
  const value = match?.[2]?.trim();
  if (!match?.[1] || !value) return null;
  return [match[1].toLowerCase(), { value: unquote(value) }];
}

/**
 * Reads settings from `postgresql.conf`, `ALTER SYSTEM` statements, or psql
 * output. As in PostgreSQL itself, the last value for a name wins.
 */
export function parseCurrentConfig(text: string): CurrentConfig {
  const entries = new Map<string, Entry>();
  for (const line of text.split(/\r?\n/)) {
    const parsed = parseLine(line);
    if (parsed) entries.set(parsed[0], parsed[1]);
  }
  const version = Number.parseInt(entries.get('server_version')?.value ?? '', 10);
  return { entries, version: Number.isNaN(version) ? null : version };
}

function memoryKb(key: SettingKey, { value, unit }: Entry): number | null {
  const match = /^(-?\d+(?:\.\d+)?)\s*([a-z]*)$/i.exec(value);
  if (!match?.[1]) return null;
  const amount = Number(match[1]);
  if (amount < 0) return amount;
  const suffix = match[2] || unit;
  const factor = suffix ? UNIT_KB[suffix.toUpperCase()] : BASE_UNIT_KB[key];
  return factor === undefined ? null : amount * factor;
}

function plainValue(value: string): string {
  const text = value.toLowerCase();
  if (['on', 'true', 'yes'].includes(text)) return 'on';
  if (['off', 'false', 'no'].includes(text)) return 'off';
  const number = Number(text);
  return text === '' || Number.isNaN(number) ? text : String(number);
}

function compareSetting(setting: TuningSetting, entry: Entry | undefined): Comparison {
  if (!entry) return { status: 'unknown', current: null };

  if (setting.unit === 'memory') {
    const kb = memoryKb(setting.key, entry);
    const same = kb !== null && kb === Number(setting.value) * 1024;
    const current =
      kb !== null && kb > 0 && kb % 1024 === 0 ? formatMemory(kb / 1024) : entry.value;
    return { status: same ? 'same' : 'changed', current };
  }
  const same = plainValue(entry.value) === plainValue(formatSettingValue(setting));
  return { status: same ? 'same' : 'changed', current: entry.value };
}

export function compareWithCurrent(
  result: TuningResult,
  current: CurrentConfig,
): Map<SettingKey, Comparison> {
  return new Map(
    result.settings.map((setting) => [
      setting.key,
      compareSetting(setting, current.entries.get(setting.key)),
    ]),
  );
}

/** Durability and maintenance settings that the pasted configuration turns off. */
export function safetyFindings(current: CurrentConfig): { name: string; risk: string }[] {
  return Object.entries(SAFETY_SETTINGS)
    .filter(([name]) => {
      const entry = current.entries.get(name);
      return entry !== undefined && ['off', '0'].includes(plainValue(entry.value));
    })
    .map(([name, risk]) => ({ name, risk }));
}
