import { NextResponse } from 'next/server';

import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { latestRestoreRuns, verifyLatestBackupRestore } from '@/lib/maintenance/restore';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ restoreRuns: latestRestoreRuns() });
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const summary = verifyLatestBackupRestore();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('maintenance', summary.status);
  redirectUrl.searchParams.set(
    'message',
    `Restore verification ${summary.status}: ${summary.integrityCheck}.`.slice(0, 180),
  );
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
