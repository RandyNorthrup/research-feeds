import { NextResponse } from 'next/server';

import {
  addMuteRule,
  deleteMuteRule,
  listMuteRules,
  setMuteRuleEnabled,
  type PreferenceMutationSummary,
} from '@/lib/dashboard/preferences';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const MUTE_ACTIONS = ['add', 'enable', 'disable', 'delete'] as const;

type MuteAction = (typeof MUTE_ACTIONS)[number];

function isMuteAction(value: FormDataEntryValue | null): value is MuteAction {
  return typeof value === 'string' && MUTE_ACTIONS.includes(value as MuteAction);
}

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function redirectFromForm(
  request: Request,
  formData: FormData,
  summary: PreferenceMutationSummary,
): NextResponse {
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('prefs', summary.status);
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  const returnPillars = formText(formData, 'returnPillars');
  if (returnPillars.length > 0) {
    redirectUrl.searchParams.set('pillars', returnPillars);
  }
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const action = formData.get('intent');

  if (!isMuteAction(action)) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Invalid mute action.',
    });
  }

  if (action === 'add') {
    return redirectFromForm(request, formData, addMuteRule(formText(formData, 'term')));
  }

  const ruleId = formText(formData, 'ruleId');
  if (ruleId.length === 0) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Missing mute rule id.',
    });
  }

  if (action === 'delete') {
    return redirectFromForm(request, formData, deleteMuteRule(ruleId));
  }

  return redirectFromForm(request, formData, setMuteRuleEnabled(ruleId, action === 'enable'));
}

export function GET() {
  return NextResponse.json({ muteRules: listMuteRules() });
}
