import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';

const EXIT_USAGE = 1;
const EXIT_VERIFY = 2;
const EXIT_TARGET_EXISTS = 3;
const REQUIRED_OK = 'ok';

function argValue(name) {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? null;
}

function verifySqliteBackup(backupPath) {
  const sqlite = new Database(backupPath, { readonly: true, fileMustExist: true });
  try {
    const rows = sqlite.pragma('integrity_check');
    return rows.map((row) => row.integrity_check).join(', ') || 'unknown';
  } finally {
    sqlite.close();
  }
}

const backupPath = argValue('backup');
const targetPath = argValue('target');
const replaceExisting = process.argv.includes('--replace');

if (backupPath === null || targetPath === null) {
  console.error(
    'Usage: node scripts/restore-backup.mjs --backup=/path/backup.db --target=/path/research-feeds.db [--replace]',
  );
  process.exit(EXIT_USAGE);
}

if (!existsSync(backupPath)) {
  console.error(`Backup does not exist: ${backupPath}`);
  process.exit(EXIT_USAGE);
}

if (existsSync(targetPath) && !replaceExisting) {
  console.error(
    `Target already exists: ${targetPath}. Pass --replace to overwrite it while the app is stopped.`,
  );
  process.exit(EXIT_TARGET_EXISTS);
}

const integrityCheck = verifySqliteBackup(backupPath);
if (integrityCheck !== REQUIRED_OK) {
  console.error(`Backup failed SQLite integrity_check: ${integrityCheck}`);
  process.exit(EXIT_VERIFY);
}

mkdirSync(path.dirname(path.resolve(targetPath)), { recursive: true });
copyFileSync(backupPath, targetPath);
console.log(`Restored ${backupPath} to ${targetPath}.`);
