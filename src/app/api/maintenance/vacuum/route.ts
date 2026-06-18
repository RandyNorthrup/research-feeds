import { NextResponse } from 'next/server';

import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { runDatabaseMaintenance } from '@/lib/maintenance/backup';

const REDIRECT_STATUS = 303;

export async function POST(request: Request) {
  const formData = await request.formData();
  const summary = runDatabaseMaintenance();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('maintenance', 'success');
  redirectUrl.searchParams.set(
    'message',
    `Checkpoint ${summary.checkpoint}, optimize ${String(summary.optimized)}, vacuum ${String(
      summary.vacuumed,
    )}.`,
  );
  applyReturnView(redirectUrl, formData);
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
