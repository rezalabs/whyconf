import type { ConfigFormat, ConfigRow } from './configText';
import type { OsType, PgVersion } from './types';

export interface ApplyStep {
  title: string;
  text: string;
  code?: string;
}

const RESTART: Record<OsType, (version: PgVersion) => string> = {
  linux: () => 'sudo systemctl restart postgresql',
  macos: (version) => `brew services restart postgresql@${version}`,
  windows: (version) => `Restart-Service postgresql-x64-${version}`,
};

const nameList = (rows: readonly ConfigRow[]): string =>
  rows.map((row) => `'${row.setting.key}'`).join(', ');

function verifyQuery(rows: readonly ConfigRow[]): string {
  return `SELECT name, current_setting(name) AS value, source, pending_restart\nFROM pg_settings\nWHERE name IN (${nameList(rows)});`;
}

/** Statements that remove every generated value from postgresql.auto.conf. */
function resetStatements(rows: readonly ConfigRow[]): string {
  return rows.map((row) => `ALTER SYSTEM RESET ${row.setting.key};`).join('\n');
}

export function applySteps(
  format: ConfigFormat,
  rows: readonly ConfigRow[],
  { os, version }: { os: OsType; version: PgVersion },
): { steps: ApplyStep[]; undo: ApplyStep } {
  const needsRestart = rows.some((row) => row.setting.restart);
  const activate: ApplyStep = needsRestart
    ? {
        title: 'Restart PostgreSQL',
        text: 'Restarting drops open connections, so pick a quiet moment. The service name can differ on your system.',
        code: RESTART[os](version),
      }
    : {
        title: 'Reload the configuration',
        text: 'None of these settings needs a restart.',
        code: 'SELECT pg_reload_conf();',
      };
  const verify: ApplyStep = {
    title: 'Check what is running',
    text: 'Every value should match, and pending_restart should be f on every row.',
    code: verifyQuery(rows),
  };

  if (format === 'docker') {
    return {
      steps: [
        {
          title: 'Merge the service',
          text: 'Copy shm_size and command into your existing database service. These flags override postgresql.conf and ALTER SYSTEM.',
        },
        {
          title: 'Recreate the container',
          text: 'The first command reports mistakes in the file; the second applies it. Data in a volume is kept.',
          code: 'docker compose config --quiet\ndocker compose up -d',
        },
        verify,
      ],
      undo: {
        title: 'Undo',
        text: 'Remove the command and shm_size lines, then run docker compose up -d again.',
      },
    };
  }

  if (format === 'alter') {
    return {
      steps: [
        {
          title: 'Run the statements as a superuser',
          text: 'Use psql. ALTER SYSTEM cannot run inside a transaction, so tools that send the whole script at once will reject it. PostgreSQL refuses a value your build does not support.',
        },
        activate,
        verify,
      ],
      undo: {
        title: 'Undo',
        text: 'This removes the values from postgresql.auto.conf, so postgresql.conf applies again. Restart afterwards.',
        code: resetStatements(rows),
      },
    };
  }

  return {
    steps: [
      {
        title: 'Add the file',
        text: 'Save it in a conf.d folder next to postgresql.conf and make sure postgresql.conf contains the line below, or paste the settings at the end of postgresql.conf. Anything set earlier with ALTER SYSTEM still wins over both.',
        code: "include_dir = 'conf.d'",
      },
      {
        title: 'Test it before restarting',
        text: 'Run this as the postgres user, with -D pointing at the folder that holds postgresql.conf. It prints a number when the configuration is valid and names the bad line when it is not. The running server is not touched.',
        code: 'postgres -D "$PGDATA" -C shared_buffers',
      },
      activate,
      verify,
    ],
    undo: {
      title: 'Undo',
      text: 'Delete the file or the pasted lines, then restart.',
    },
  };
}
