import type { DbSize, OsType, StorageType, Workload } from './types';

export const OS_LABELS: Record<OsType, string> = {
  linux: 'Linux',
  macos: 'macOS',
  windows: 'Windows',
};

export const WORKLOAD_LABELS: Record<Workload, string> = {
  web: 'Web application',
  oltp: 'Transactions (OLTP)',
  dw: 'Data warehouse',
  desktop: 'Desktop or development',
  mixed: 'Mixed workload',
};

export const WORKLOAD_DESCRIPTIONS: Record<Workload, { summary: string; examples: string }> = {
  web: {
    summary: 'Many short, simple queries, mostly reads.',
    examples: 'Websites, APIs, SaaS back ends.',
  },
  oltp: {
    summary: 'Many concurrent short transactions with frequent writes.',
    examples: 'Payments, orders, bookings, inventory.',
  },
  dw: {
    summary: 'Few long queries over large data, plus bulk loads.',
    examples: 'Reporting, analytics, business intelligence.',
  },
  desktop: {
    summary: 'Shares the machine with other programs, so it gets less memory.',
    examples: 'Developer workstations, local or test databases.',
  },
  mixed: {
    summary: 'Short transactions and heavy reports on one server.',
    examples: 'An application that also runs reports against its primary.',
  },
};

export const STORAGE_LABELS: Record<StorageType, string> = {
  nvme: 'NVMe',
  ssd: 'SSD',
  san: 'SAN or network storage',
  hdd: 'HDD',
};

export const STORAGE_HINTS: Record<StorageType, string> = {
  nvme: 'Local NVMe, or a high-IOPS cloud volume.',
  ssd: 'SATA or SAS SSD, or a standard cloud volume.',
  san: 'Network-attached, with higher latency.',
  hdd: 'Spinning disks; random reads are slow.',
};

export const DB_SIZE_LABELS: Record<DbSize, string> = {
  fits: 'Fits in RAM',
  mid: '1 to 3 times RAM',
  larger: 'More than 3 times RAM',
};

export const DB_SIZE_HINTS: Record<DbSize, string> = {
  fits: 'Reads mostly come from memory.',
  mid: 'The busy part roughly fits in memory.',
  larger: 'Many reads go to storage.',
};
