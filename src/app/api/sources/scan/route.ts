import { NextResponse } from 'next/server';

import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { runWeeklySourceScan } from '@/lib/sources/ai-scan';

const REDIRECT_STATUS = 303;

function scanMessage(summary: Awaited<ReturnType<typeof runWeeklySourceScan>>): string {
  if (summary.status === 'success') {
    return `Source scan found ${summary.candidatesFound} candidates, created ${summary.suggestionsCreated} suggestions, and removed or paused ${summary.sourcesRemoved} failing sources.`;
  }

  return summary.errorMessage ?? 'Source scan did not complete.';
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const summary = await runWeeklySourceScan();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', summary.status === 'success' ? 'success' : 'failed');
  redirectUrl.searchParams.set('message', scanMessage(summary).slice(0, 180));
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function GET() {
  const summary = await runWeeklySourceScan();
  return NextResponse.json(summary);
}
