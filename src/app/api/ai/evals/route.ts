import { NextResponse } from 'next/server';

import { latestAiEvalRuns, runAiEvalSuite } from '@/lib/ai/evals';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

export function GET() {
  return NextResponse.json({ evalRuns: latestAiEvalRuns() });
}

export function POST(request: Request) {
  const summary = runAiEvalSuite();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('evals', summary.status);
  redirectUrl.searchParams.set(
    'message',
    `AI evals ${summary.status}: ${summary.casesPassed}/${summary.casesRun} passed.`.slice(0, 180),
  );
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
