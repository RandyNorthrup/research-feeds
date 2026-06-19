import { NextResponse } from 'next/server';

import { clearSavedFeedback, isFeedbackAction, recordFeedback } from '@/lib/dashboard/feedback';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const SAVED_VIEW = 'saved';

function formText(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === 'string' && value.length > 0 ? value : null;
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const wantsJson = request.headers.get('accept')?.includes('application/json') ?? false;
  const itemId = formData.get('itemId');
  const action = formData.get('action');

  if (typeof itemId !== 'string' || itemId.length === 0) {
    return NextResponse.json({ error: 'Missing itemId' }, { status: 400 });
  }

  if (typeof action !== 'string' || !isFeedbackAction(action)) {
    return NextResponse.json({ error: 'Invalid feedback action' }, { status: 400 });
  }

  if (action === 'unsave') {
    clearSavedFeedback(itemId);
  } else {
    recordFeedback(itemId, action);
  }

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('feedback', action);
  const returnPillars = formText(formData, 'returnPillars');
  const returnView = formText(formData, 'returnView');
  if (returnPillars !== null) {
    redirectUrl.searchParams.set('pillars', returnPillars);
  }
  if (returnView === SAVED_VIEW) {
    redirectUrl.searchParams.set('view', SAVED_VIEW);
  }

  if (wantsJson) {
    return NextResponse.json({ feedback: action });
  }

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
