import { NextResponse } from 'next/server';

import { isFeedbackAction, recordFeedback } from '@/lib/dashboard/feedback';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

export async function POST(request: Request) {
  const formData = await request.formData();
  const itemId = formData.get('itemId');
  const action = formData.get('action');

  if (typeof itemId !== 'string' || itemId.length === 0) {
    return NextResponse.json({ error: 'Missing itemId' }, { status: 400 });
  }

  if (typeof action !== 'string' || !isFeedbackAction(action)) {
    return NextResponse.json({ error: 'Invalid feedback action' }, { status: 400 });
  }

  recordFeedback(itemId, action);

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('feedback', action);
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
