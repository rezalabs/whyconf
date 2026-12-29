import { formatMemory, formatMemoryApprox, formatNumber } from './format';
import { DB_SIZE_LABELS, OS_LABELS, STORAGE_LABELS, WORKLOAD_LABELS } from './labels';
import { SITE_NAME } from './meta';
import type { SettingKey, TuningResult, TuningSetting, WarningItem, WarningLevel } from './types';

export type ConfigFormat = 'conf' | 'alter' | 'docker';

export interface ConfigRow {
  setting: TuningSetting;
  /** The statement without its trailing note, as shown beside the reason. */
  code: string;
  note: string | null;
}

export interface ConfigBuild {
  rows: ConfigRow[];
  /** The complete file, with the warnings on top when requested. */
  text: string;
}

const WARNING_GROUP_ORDER: readonly WarningLevel[] = ['startup', 'memory', 'note'];

export const WARNING_GROUP_TITLES: Record<WarningLevel, { title: string; comment: string }> = {
  startup: { title: 'May prevent startup', comment: 'WARNING (may prevent startup)' },
  memory: { title: 'Memory risk', comment: 'WARNING (memory risk)' },
  note: { title: 'Good to know', comment: 'NOTE' },
};

export const FILE_NAMES: Record<ConfigFormat, string> = {
  conf: `${SITE_NAME}.conf`,
  alter: `${SITE_NAME}.sql`,
  docker: 'compose.postgres.yaml',
};

export function groupWarnings(
  warnings: readonly WarningItem[],
): { level: WarningLevel; warnings: WarningItem[] }[] {
  return WARNING_GROUP_ORDER.map((level) => ({
    level,
    warnings: warnings.filter((warning) => warning.level === level),
  })).filter((group) => group.warnings.length > 0);
}

export function formatSettingValue(setting: TuningSetting): string {
  return setting.unit === 'memory' && typeof setting.value === 'number'
    ? formatMemory(setting.value)
    : String(setting.value);
}

/**
 * Size for the container's /dev/shm. Parallel hash joins exchange data there,
 * and Docker's 64MB default makes them fail with "could not resize shared
 * memory segment".
 */
function dockerShmMb(result: TuningResult): number {
  const perGather = result.settings.find((s) => s.key === 'max_parallel_workers_per_gather');
  const workers = typeof perGather?.value === 'number' ? perGather.value : 2;
  const wanted = Math.max(256, result.budget.workMemMb * (workers + 1) * 2);
  return Math.max(64, Math.min(wanted, Math.floor(result.input.ramMb / 4)));
}

const prefix = (format: ConfigFormat): string => (format === 'alter' ? '--' : '#');

function headerLines(result: TuningResult, format: ConfigFormat): string[] {
  const { input, connections, connectionsAssumed } = result;
  const cpuText = input.cpus ? `${formatNumber(input.cpus)} vCPU` : 'CPU count not provided';
  return [
    `${SITE_NAME} starting configuration`,
    `PostgreSQL ${input.version} on ${OS_LABELS[input.os]}, ${cpuText}, ${formatMemoryApprox(input.ramMb)} RAM`,
    `Workload: ${WORKLOAD_LABELS[input.workload]}`,
    `Database: ${DB_SIZE_LABELS[input.dbSize]}; storage: ${STORAGE_LABELS[input.storage]}`,
    `Connections: ${formatNumber(connections)} (${connectionsAssumed ? 'assumed' : 'provided'})`,
  ].map((line) => `${prefix(format)} ${line}`);
}

function settingNote({ key, restart }: TuningSetting): string | null {
  if (restart) return 'restart required';
  return key === 'max_wal_size' ? 'needs free disk space' : null;
}

function settingCode(setting: TuningSetting, format: ConfigFormat): string {
  const value = formatSettingValue(setting);
  if (format === 'alter') return `ALTER SYSTEM SET ${setting.key} = '${value}';`;
  if (format === 'docker') return `- --${setting.key}=${value}`;
  return `${setting.key} = ${value}`;
}

function warningLines(warnings: readonly WarningItem[], format: ConfigFormat): string[] {
  const mark = prefix(format);
  return groupWarnings(warnings).flatMap((group, index) => [
    ...(index > 0 ? [mark] : []),
    `${mark} ${WARNING_GROUP_TITLES[group.level].comment}`,
    ...group.warnings.flatMap((warning) => [
      `${mark} ${warning.text}`,
      ...(warning.code ? [`${mark}   ${warning.code}`] : []),
    ]),
  ]);
}

export function buildConfiguration(
  result: TuningResult,
  {
    format,
    includeWarnings,
    only,
  }: {
    format: ConfigFormat;
    includeWarnings: boolean;
    /** Limits the output to these settings, for a result that lists only changes. */
    only?: ReadonlySet<SettingKey> | undefined;
  },
): ConfigBuild {
  const rows: ConfigRow[] = result.settings
    .filter((setting) => !only || only.has(setting.key))
    // Docker's default seccomp profile blocks io_uring, so the container would not start.
    .filter((setting) => format !== 'docker' || setting.key !== 'io_method')
    .map((setting) => ({
      setting,
      code: settingCode(setting, format),
      note: format === 'docker' ? null : settingNote(setting),
    }));

  const width = Math.max(0, ...rows.map((row) => row.code.length));
  const body = rows.map(({ code, note }) =>
    note ? `${code.padEnd(width)} ${prefix(format)} ${note}` : code,
  );

  const sections: string[][] = [];
  if (includeWarnings && result.warnings.length > 0) {
    sections.push(warningLines(result.warnings, format));
  }
  sections.push(headerLines(result, format));
  if (format === 'docker') {
    sections.push([
      '# Merge into your compose file; keep your own environment and volumes.',
      'services:',
      '  db:',
      `    image: postgres:${result.input.version}`,
      `    shm_size: ${dockerShmMb(result)}mb`,
      '    command:',
      '      - postgres',
      ...body.map((line) => `      ${line}`),
    ]);
  } else {
    sections.push(body);
  }

  return { rows, text: `${sections.map((lines) => lines.join('\n')).join('\n\n')}\n` };
}
