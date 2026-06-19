import { NextResponse } from 'next/server';

import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl } from '@/lib/http/redirect';
import { createDatabaseBackup, latestBackupRuns, pruneOldBackups } from '@/lib/maintenance/backup';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ backupRuns: latestBackupRuns() });
}

export function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const summary = createDatabaseBackup();
  const pruned = pruneOldBackups();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('maintenance', summary.status);
  redirectUrl.searchParams.set(
    'message',
    `${summary.status === 'success' ? 'Backup created' : summary.errorMessage}. Pruned ${pruned}.`.slice(
      0,
      180,
    ),
  );
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
