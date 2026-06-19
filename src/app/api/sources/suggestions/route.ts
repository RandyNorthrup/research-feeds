import { NextResponse } from 'next/server';

import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import {
  approveSourceSuggestion,
  listSourceSuggestions,
  rejectSourceSuggestion,
} from '@/lib/sources/suggestions';

const REDIRECT_STATUS = 303;
const SUGGESTION_ACTIONS = ['approve', 'reject'] as const;

type SuggestionAction = (typeof SUGGESTION_ACTIONS)[number];

function isSuggestionAction(value: FormDataEntryValue | null): value is SuggestionAction {
  return typeof value === 'string' && SUGGESTION_ACTIONS.includes(value as SuggestionAction);
}

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

export function GET() {
  return NextResponse.json({ suggestions: listSourceSuggestions() });
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const action = formData.get('intent');
  const suggestionId = formText(formData, 'suggestionId');
  const summary =
    action === 'approve'
      ? approveSourceSuggestion(suggestionId)
      : action === 'reject'
        ? rejectSourceSuggestion(suggestionId)
        : { status: 'failed' as const, message: 'Invalid suggestion action.' };
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', isSuggestionAction(action) ? summary.status : 'failed');
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
