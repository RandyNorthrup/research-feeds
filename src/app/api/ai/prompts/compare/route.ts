import { NextResponse } from 'next/server';

import { comparePromptVersions, latestPromptComparisons } from '@/lib/ai/prompt-tools';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ comparisons: latestPromptComparisons() });
}

export function POST(request: Request) {
  const summary = comparePromptVersions();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ai', summary.status);
  redirectUrl.searchParams.set('scored', '0');

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
