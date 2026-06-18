import { NextResponse } from 'next/server';

import { latestSimilarities, refreshItemSimilarity } from '@/lib/ai/similarity';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ similarities: latestSimilarities() });
}

export function POST(request: Request) {
  const summary = refreshItemSimilarity();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ai', 'success');
  redirectUrl.searchParams.set('scored', String(summary.pairsStored));

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
