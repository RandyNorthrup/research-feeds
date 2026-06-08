import { NextResponse } from 'next/server';

import { logger } from '@/lib/config/logger';
import { APP_NAME, APP_VERSION } from '@/lib/constants';

// The response includes the current time, so it must never be statically cached.
export const dynamic = 'force-dynamic';

/** Liveness/health probe. Returns app identity and current server time. */
export function GET() {
  logger.debug('health check served');
  return NextResponse.json({
    status: 'ok',
    name: APP_NAME,
    version: APP_VERSION,
    time: new Date().toISOString(),
  });
}
