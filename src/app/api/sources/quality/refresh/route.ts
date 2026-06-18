import { NextResponse } from 'next/server';

import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { listSourceQualitySnapshots, refreshSourceQualitySnapshots } from '@/lib/sources/quality';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ quality: listSourceQualitySnapshots() });
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const summary = refreshSourceQualitySnapshots();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', 'success');
  redirectUrl.searchParams.set(
    'message',
    `Quality scored ${summary.computed} sources: ${summary.pause} pause, ${summary.review} review.`,
  );
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
