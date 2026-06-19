import crypto from 'node:crypto';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

import { desc } from 'drizzle-orm';

import { getEnv } from '@/lib/config/env';
import { getDb, getSqlite } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { backupRuns } from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';

const BACKUP_FILE_PREFIX = 'research-feeds';
const BACKUP_FILE_EXTENSION = '.db';
const ISO_FILENAME_PATTERN = /[:.]/g;
const RANDOM_SUFFIX_LENGTH = 8;
const DAYS_TO_MS = 24 * 60 * 60 * 1_000;
const INITIAL_COUNT = 0;

export type BackupSummary = {
  id: string;
  status: 'success' | 'failed';
  path: string;
  sizeBytes: number;
  errorMessage: string | null;
};

export type MaintenanceSummary = {
  checkpoint: string;
  optimized: boolean;
  vacuumed: boolean;
};

function backupDirectory(): string {
  const env = getEnv();
  const resolved = path.resolve(env.BACKUP_DIR);
  mkdirSync(resolved, { recursive: true });
  return resolved;
}

function backupFilePath(now: Date): string {
  const timestamp = now.toISOString().replace(ISO_FILENAME_PATTERN, '-');
  const suffix = crypto.randomUUID().slice(0, RANDOM_SUFFIX_LENGTH);
  return path.join(
    backupDirectory(),
    `${BACKUP_FILE_PREFIX}-${timestamp}-${suffix}${BACKUP_FILE_EXTENSION}`,
  );
}

function recordBackup(summary: BackupSummary, startedAt: string, finishedAt: string): void {
  getDb()
    .insert(backupRuns)
    .values({
      id: summary.id,
      path: summary.path,
      status: summary.status,
      startedAt,
      finishedAt,
      sizeBytes: summary.sizeBytes,
      errorMessage: summary.errorMessage,
    })
    .run();
}

export function createDatabaseBackup(): BackupSummary {
  runMigrations();
  const id = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const backupPath = backupFilePath(new Date(startedAt));

  try {
    const sqlite = getSqlite();
    sqlite.pragma('wal_checkpoint(TRUNCATE)');
    sqlite.prepare('VACUUM INTO ?').run(backupPath);
    const sizeBytes = statSync(backupPath).size;
    const summary: BackupSummary = {
      id,
      status: 'success',
      path: backupPath,
      sizeBytes,
      errorMessage: null,
    };
    recordBackup(summary, startedAt, new Date().toISOString());
    recordMetric('backup.size_bytes', sizeBytes, 'bytes', { status: 'success' });
    return summary;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown backup error';
    const summary: BackupSummary = {
      id,
      status: 'failed',
      path: backupPath,
      sizeBytes: INITIAL_COUNT,
      errorMessage: message,
    };
    recordBackup(summary, startedAt, new Date().toISOString());
    recordMetric('backup.failed', 1, 'runs', { status: 'failed' });
    return summary;
  }
}

export function pruneOldBackups(): number {
  const env = getEnv();
  const cutoffMs = Date.now() - env.BACKUP_RETENTION_DAYS * DAYS_TO_MS;
  let removed = INITIAL_COUNT;

  for (const entry of readdirSync(backupDirectory(), { withFileTypes: true })) {
    if (
      !entry.isFile() ||
      !entry.name.startsWith(BACKUP_FILE_PREFIX) ||
      !entry.name.endsWith(BACKUP_FILE_EXTENSION)
    ) {
      continue;
    }

    const entryPath = path.join(backupDirectory(), entry.name);
    if (statSync(entryPath).mtimeMs >= cutoffMs) {
      continue;
    }

    rmSync(entryPath, { force: true });
    removed += 1;
  }

  return removed;
}

export function runDatabaseMaintenance(): MaintenanceSummary {
  runMigrations();
  const sqlite = getSqlite();
  sqlite.pragma('wal_checkpoint(TRUNCATE)');
  sqlite.pragma('optimize');
  sqlite.exec('VACUUM');
  recordMetric('database.maintenance', 1, 'runs');
  return {
    checkpoint: 'TRUNCATE',
    optimized: true,
    vacuumed: true,
  };
}

export function latestBackupRuns(limit = 5) {
  runMigrations();
  return getDb()
    .select({
      id: backupRuns.id,
      path: backupRuns.path,
      status: backupRuns.status,
      finishedAt: backupRuns.finishedAt,
      sizeBytes: backupRuns.sizeBytes,
      errorMessage: backupRuns.errorMessage,
    })
    .from(backupRuns)
    .orderBy(desc(backupRuns.startedAt))
    .limit(limit)
    .all();
}
