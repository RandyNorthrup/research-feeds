import { NextResponse } from 'next/server';

import { appRedirectUrl } from '@/lib/http/redirect';
import { runDatabaseMaintenance } from '@/lib/maintenance/backup';

const REDIRECT_STATUS = 303;

export function POST(request: Request) {
  const summary = runDatabaseMaintenance();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('maintenance', 'success');
  redirectUrl.searchParams.set(
    'message',
    `Checkpoint ${summary.checkpoint}, optimize ${String(summary.optimized)}, vacuum ${String(
      summary.vacuumed,
    )}.`,
  );
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
