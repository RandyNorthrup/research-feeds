import crypto from 'node:crypto';
import { existsSync } from 'node:fs';

import Database from 'better-sqlite3';
import { desc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { backupRuns, restoreRuns } from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';

const DEFAULT_RESTORE_RUN_LIMIT = 5;
const TABLES_TO_COUNT = [
  'sources',
  'items',
  'ingestion_runs',
  'ai_runs',
  'owner_feedback',
  'backup_runs',
] as const;
const INITIAL_COUNT = 0;

export type RestoreVerificationSummary = {
  id: string;
  status: 'success' | 'failed';
  backupPath: string;
  integrityCheck: string;
  tableCounts: Record<string, number>;
  errorMessage: string | null;
};

function recordRestore(summary: RestoreVerificationSummary, startedAt: string, finishedAt: string) {
  getDb()
    .insert(restoreRuns)
    .values({
      id: summary.id,
      backupPath: summary.backupPath,
      status: summary.status,
      startedAt,
      finishedAt,
      integrityCheck: summary.integrityCheck,
      tableCountsJson: JSON.stringify(summary.tableCounts),
      errorMessage: summary.errorMessage,
    })
    .run();
}

function latestSuccessfulBackupPath(): string | null {
  return (
    getDb()
      .select({ path: backupRuns.path })
      .from(backupRuns)
      .where(eq(backupRuns.status, 'success'))
      .orderBy(desc(backupRuns.startedAt))
      .limit(1)
      .get()?.path ?? null
  );
}

function countTables(sqlite: Database.Database): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const tableName of TABLES_TO_COUNT) {
    const row = sqlite.prepare(`SELECT COUNT(*) AS count FROM ${tableName}`).get() as
      | { count: number }
      | undefined;
    counts[tableName] = row?.count ?? INITIAL_COUNT;
  }

  return counts;
}

export function verifyLatestBackupRestore(): RestoreVerificationSummary {
  runMigrations();
  const id = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const backupPath = latestSuccessfulBackupPath();

  if (backupPath === null) {
    const summary: RestoreVerificationSummary = {
      id,
      status: 'failed',
      backupPath: '',
      integrityCheck: 'not-run',
      tableCounts: {},
      errorMessage: 'No successful backup is available to verify.',
    };
    recordRestore(summary, startedAt, new Date().toISOString());
    return summary;
  }

  if (!existsSync(/* turbopackIgnore: true */ backupPath)) {
    const summary: RestoreVerificationSummary = {
      id,
      status: 'failed',
      backupPath,
      integrityCheck: 'not-run',
      tableCounts: {},
      errorMessage: 'Latest backup file no longer exists on disk.',
    };
    recordRestore(summary, startedAt, new Date().toISOString());
    return summary;
  }

  let sqlite: Database.Database | null = null;
  try {
    sqlite = new Database(/* turbopackIgnore: true */ backupPath, {
      readonly: true,
      fileMustExist: true,
    });
    const integrityRows = sqlite.pragma('integrity_check') as readonly {
      integrity_check: string;
    }[];
    const integrityCheck = integrityRows.map((row) => row.integrity_check).join(', ') || 'unknown';
    const tableCounts = countTables(sqlite);
    const status = integrityCheck === 'ok' ? 'success' : 'failed';
    const summary: RestoreVerificationSummary = {
      id,
      status,
      backupPath,
      integrityCheck,
      tableCounts,
      errorMessage:
        status === 'success' ? null : `SQLite integrity_check returned ${integrityCheck}.`,
    };
    recordRestore(summary, startedAt, new Date().toISOString());
    recordMetric('restore_verify.tables_counted', Object.keys(tableCounts).length, 'tables', {
      status,
    });
    return summary;
  } catch (error) {
    const summary: RestoreVerificationSummary = {
      id,
      status: 'failed',
      backupPath,
      integrityCheck: 'failed',
      tableCounts: {},
      errorMessage: error instanceof Error ? error.message : 'Unknown restore verification error.',
    };
    recordRestore(summary, startedAt, new Date().toISOString());
    return summary;
  } finally {
    sqlite?.close();
  }
}

export function latestRestoreRuns(limit = DEFAULT_RESTORE_RUN_LIMIT) {
  runMigrations();
  return getDb()
    .select({
      id: restoreRuns.id,
      backupPath: restoreRuns.backupPath,
      status: restoreRuns.status,
      startedAt: restoreRuns.startedAt,
      finishedAt: restoreRuns.finishedAt,
      integrityCheck: restoreRuns.integrityCheck,
      tableCountsJson: restoreRuns.tableCountsJson,
      errorMessage: restoreRuns.errorMessage,
    })
    .from(restoreRuns)
    .orderBy(desc(restoreRuns.startedAt))
    .limit(limit)
    .all();
}
