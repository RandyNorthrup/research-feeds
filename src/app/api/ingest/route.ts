import { NextResponse } from 'next/server';

import { getEnv } from '@/lib/config/env';
import { appRedirectUrl } from '@/lib/http/redirect';
import { ingestSources, pruneOldItems } from '@/lib/ingestion/service';

const REDIRECT_STATUS = 303;

export async function POST(request: Request) {
  const formData = await request.formData();
  const rawPillars = formData.get('pillars');
  const pillarSlugs =
    typeof rawPillars === 'string' && rawPillars.length > 0 ? rawPillars.split(',') : undefined;

  const summary =
    pillarSlugs === undefined ? await ingestSources() : await ingestSources({ pillarSlugs });
  pruneOldItems(getEnv().RETENTION_DAYS);

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ingest', summary.status);
  redirectUrl.searchParams.set('found', String(summary.itemsFound));

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function GET() {
  const summary = await ingestSources();
  pruneOldItems(getEnv().RETENTION_DAYS);

  return NextResponse.json(summary);
}
