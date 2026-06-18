import { NextResponse } from 'next/server';

import { logger } from '@/lib/config/logger';
import { APP_NAME, APP_VERSION } from '@/lib/constants';
import { getSqlite } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';

// The response includes the current time, so it must never be statically cached.
export const dynamic = 'force-dynamic';

/** Liveness/health probe. Returns app identity and current server time. */
export function GET() {
  logger.debug('health check served');
  runMigrations();
  const dbOk = getSqlite().prepare('SELECT 1 AS ok').get() !== undefined;

  return NextResponse.json({
    status: 'ok',
    name: APP_NAME,
    version: APP_VERSION,
    time: new Date().toISOString(),
    db: dbOk ? 'ok' : 'error',
  });
}
