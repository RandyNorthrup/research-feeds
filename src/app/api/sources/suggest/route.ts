import { NextResponse } from 'next/server';

import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { createSourceSuggestions } from '@/lib/sources/suggestions';

const REDIRECT_STATUS = 303;

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function formPillars(formData: FormData): readonly string[] {
  return formData
    .getAll('pillarSlugs')
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const redirectUrl = appRedirectUrl(request);

  try {
    const summary = await createSourceSuggestions(
      formText(formData, 'websiteUrl'),
      formPillars(formData),
    );
    redirectUrl.searchParams.set('source', summary.status);
    redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  } catch (error) {
    redirectUrl.searchParams.set('source', 'failed');
    redirectUrl.searchParams.set(
      'message',
      error instanceof Error ? error.message.slice(0, 180) : 'Unknown suggestion error.',
    );
  }
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
