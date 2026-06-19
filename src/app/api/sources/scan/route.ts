import { NextResponse } from 'next/server';

import { methodNotAllowed, rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { runWeeklySourceScan } from '@/lib/sources/ai-scan';

const REDIRECT_STATUS = 303;

function wantsJson(request: Request): boolean {
  return request.headers.get('accept')?.includes('application/json') ?? false;
}

function scanMessage(summary: Awaited<ReturnType<typeof runWeeklySourceScan>>): string {
  if (summary.status === 'success') {
    return `Source scan found ${summary.candidatesFound} candidates, created ${summary.suggestionsCreated} suggestions, and removed or paused ${summary.sourcesRemoved} failing sources.`;
  }

  return summary.errorMessage ?? 'Source scan did not complete.';
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  if (wantsJson(request)) {
    return NextResponse.json(await runWeeklySourceScan());
  }

  const formData = await request.formData();
  const summary = await runWeeklySourceScan();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', summary.status === 'success' ? 'success' : 'failed');
  redirectUrl.searchParams.set('message', scanMessage(summary).slice(0, 180));
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export function GET() {
  return methodNotAllowed('POST');
}
