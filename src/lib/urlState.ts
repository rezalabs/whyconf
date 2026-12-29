import { suggestConnections } from './model/compute';
import { DB_SIZES, MEMORY_UNITS, OS_TYPES, STORAGE_TYPES, WORKLOADS } from './model/types';
import type {
  DbSize,
  MemoryUnit,
  OsType,
  PgVersion,
  StorageType,
  TuningInput,
  Workload,
} from './model/types';
import { DEFAULT_VERSION, PG_VERSIONS } from './model/types';

export interface FormValues {
  version: string;
  os: OsType;
  workload: Workload;
  ram: string;
  ramUnit: MemoryUnit;
  cpus: string;
  connections: string;
  storage: StorageType;
  dbSize: DbSize;
  /** Use values that need a build with LZ4 or io_uring support. */
  extras: boolean;
}

export type FormErrors = Partial<Record<'ram' | 'cpus' | 'connections', string>>;

const MB_PER_GB = 1024;
const MB_PER_TB = 1024 * 1024;
const MIN_RAM_MB = 64;
const MAX_RAM_MB = 64 * MB_PER_TB;
const DECIMAL = /^\d+(\.\d+)?$/;

export const DEFAULT_FORM_VALUES: FormValues = {
  version: String(DEFAULT_VERSION),
  os: 'linux',
  workload: 'web',
  ram: '16',
  ramUnit: 'GB',
  cpus: '4',
  connections: '',
  storage: 'ssd',
  dbSize: 'mid',
  extras: false,
};

const PARAM_NAMES: (keyof FormValues)[] = [
  'version',
  'os',
  'workload',
  'ram',
  'ramUnit',
  'cpus',
  'connections',
  'storage',
  'dbSize',
  'extras',
];

const isVersion = (value: string): value is `${PgVersion}` =>
  (PG_VERSIONS as readonly number[]).includes(Number(value));

const isOs = (value: string): value is OsType => (OS_TYPES as readonly string[]).includes(value);
const isWorkload = (value: string): value is Workload =>
  (WORKLOADS as readonly string[]).includes(value);
const isStorage = (value: string): value is StorageType =>
  (STORAGE_TYPES as readonly string[]).includes(value);
const isDbSize = (value: string): value is DbSize =>
  (DB_SIZES as readonly string[]).includes(value);
const isUnit = (value: string): value is MemoryUnit =>
  (MEMORY_UNITS as readonly string[]).includes(value);

/** Form values from the URL. Invalid or missing values fall back to defaults. */
export function formValuesFromParams(params: URLSearchParams): FormValues {
  const next = { ...DEFAULT_FORM_VALUES };
  // A link that describes a server but leaves the CPU count out means "not
  // provided", which is different from the example value on a bare visit.
  if (params.has('ram')) {
    next.cpus = '';
  }
  for (const key of PARAM_NAMES) {
    const value = params.get(key);
    if (value === null) {
      continue;
    }
    switch (key) {
      case 'version':
        if (isVersion(value)) next.version = String(Number(value));
        break;
      case 'os':
        if (isOs(value)) next.os = value;
        break;
      case 'workload':
        if (isWorkload(value)) next.workload = value;
        break;
      case 'ram':
        if (DECIMAL.test(value)) next.ram = value;
        break;
      case 'ramUnit':
        if (isUnit(value)) next.ramUnit = value;
        break;
      case 'cpus':
        if (/^\d+$/.test(value)) next.cpus = value;
        break;
      case 'connections':
        if (/^\d+$/.test(value)) next.connections = value;
        break;
      case 'storage':
        if (isStorage(value)) next.storage = value;
        break;
      case 'dbSize':
        if (isDbSize(value)) next.dbSize = value;
        break;
      case 'extras':
        next.extras = value === '1';
        break;
    }
  }
  return next;
}

export function formValuesToParams(values: FormValues): URLSearchParams {
  const params = new URLSearchParams();
  params.set('version', values.version);
  params.set('os', values.os);
  params.set('workload', values.workload);
  params.set('ramUnit', values.ramUnit);
  params.set('storage', values.storage);
  params.set('dbSize', values.dbSize);
  if (values.extras) {
    params.set('extras', '1');
  }
  if (values.ram !== '') {
    params.set('ram', values.ram);
  }
  if (values.cpus !== '') {
    params.set('cpus', values.cpus);
  }
  if (values.connections !== '') {
    params.set('connections', values.connections);
  }
  return params;
}

function ramToMb({ ram, ramUnit }: Pick<FormValues, 'ram' | 'ramUnit'>): number {
  const factor = ramUnit === 'MB' ? 1 : ramUnit === 'GB' ? MB_PER_GB : MB_PER_TB;
  return Math.floor(Number(ram) * factor);
}

/** Splits an entry such as "7.5 GB" or "512mb" into a number and a unit. */
export function parseMemoryEntry(text: string): { ram: string; ramUnit?: MemoryUnit } | null {
  const match = /^\s*(\d+(?:\.\d+)?)\s*([mgt])?(?:i?b)?\s*$/i.exec(text);
  if (!match?.[1]) {
    return null;
  }
  const unit = match[2]?.toUpperCase();
  return unit ? { ram: match[1], ramUnit: `${unit}B` as MemoryUnit } : { ram: match[1] };
}

export function validateForm(values: FormValues): FormErrors {
  const errors: FormErrors = {};
  if (!DECIMAL.test(values.ram)) {
    errors.ram = 'Enter the total memory as a number, for example 64 or 7.5.';
  } else if (ramToMb(values) < MIN_RAM_MB) {
    errors.ram = 'Use at least 64MB.';
  } else if (ramToMb(values) > MAX_RAM_MB) {
    errors.ram = 'Use 64TB or less.';
  }

  if (values.cpus !== '') {
    const cpus = Number(values.cpus);
    if (!/^\d+$/.test(values.cpus)) {
      errors.cpus = 'Use a whole number.';
    } else if (cpus < 1 || cpus > 1024) {
      errors.cpus = 'Use between 1 and 1024.';
    }
  }

  if (values.connections !== '') {
    const connections = Number(values.connections);
    if (!/^\d+$/.test(values.connections)) {
      errors.connections = 'Use a whole number.';
    } else if (connections < 20 || connections > 260_000) {
      errors.connections = 'Use between 20 and 260,000.';
    }
  }

  return errors;
}

export function formValuesToInput(values: FormValues): TuningInput | null {
  const errors = validateForm(values);
  if (Object.keys(errors).length > 0) {
    return null;
  }
  const version = PG_VERSIONS.find((candidate) => String(candidate) === values.version);
  if (version === undefined) {
    return null;
  }
  return {
    version,
    os: values.os,
    workload: values.workload,
    ramMb: ramToMb(values),
    cpus: values.cpus === '' ? null : Number(values.cpus),
    connections: values.connections === '' ? null : Number(values.connections),
    storage: values.storage,
    dbSize: values.dbSize,
    buildFeatures: values.extras,
  };
}

export function suggestedConnectionsFor(values: FormValues): number {
  const input = formValuesToInput(values);
  if (input === null) {
    return 0;
  }
  return suggestConnections(input);
}

export interface ExamplePreset {
  label: string;
  description: string;
  values: FormValues;
}

export const EXAMPLES: readonly ExamplePreset[] = [
  {
    label: 'a small web server',
    description: '4 vCPU, 8GB RAM, SSD',
    values: {
      ...DEFAULT_FORM_VALUES,
      ram: '8',
      cpus: '4',
      workload: 'web',
      storage: 'ssd',
    },
  },
  {
    label: 'an analytics server',
    description: '32 vCPU, 128GB RAM, NVMe',
    values: {
      ...DEFAULT_FORM_VALUES,
      ram: '128',
      cpus: '32',
      workload: 'dw',
      storage: 'nvme',
      dbSize: 'larger',
    },
  },
  {
    label: 'a developer laptop',
    description: '8 vCPU, 16GB RAM, NVMe',
    values: {
      ...DEFAULT_FORM_VALUES,
      ram: '16',
      cpus: '8',
      workload: 'desktop',
      storage: 'nvme',
      dbSize: 'fits',
    },
  },
];
