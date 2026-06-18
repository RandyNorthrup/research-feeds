import { mkdirSync } from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';

import { getEnv } from '@/lib/config/env';

import * as schema from './schema';

const BUSY_TIMEOUT_MS = 5_000;

type DbState = {
  sqlite: Database.Database;
  orm: BetterSQLite3Database<typeof schema>;
};

let state: DbState | undefined;

function ensureParentDirectory(databasePath: string): void {
  const parent = path.dirname(path.resolve(databasePath));
  mkdirSync(parent, { recursive: true });
}

function openSqlite(databasePath: string): Database.Database {
  ensureParentDirectory(databasePath);
  const sqlite = new Database(databasePath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma(`busy_timeout = ${BUSY_TIMEOUT_MS}`);
  return sqlite;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (state === undefined) {
    const sqlite = openSqlite(getEnv().DATABASE_PATH);
    state = {
      sqlite,
      orm: drizzle(sqlite, { schema }),
    };
  }

  return state.orm;
}

export function getSqlite(): Database.Database {
  if (state === undefined) {
    getDb();
  }

  if (state === undefined) {
    throw new Error('Database failed to initialize.');
  }

  return state.sqlite;
}

export function closeDbForTests(): void {
  state?.sqlite.close();
  state = undefined;
}
