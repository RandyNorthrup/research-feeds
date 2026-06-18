import { NextResponse } from 'next/server';

import { runAiCuration } from '@/lib/ai/curation';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

export async function POST(request: Request) {
  const formData = await request.formData();
  const force = formData.get('force') === 'true';
  const summary = await runAiCuration({ force });

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ai', summary.status);
  redirectUrl.searchParams.set('scored', String(summary.itemsScored));
  applyReturnView(redirectUrl, formData);
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function GET() {
  const summary = await runAiCuration({ force: true });
  return NextResponse.json(summary);
}
