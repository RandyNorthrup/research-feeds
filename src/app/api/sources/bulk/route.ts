import { NextResponse } from 'next/server';

import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { pauseLowQualitySources } from '@/lib/sources/quality';

const REDIRECT_STATUS = 303;
const BULK_ACTIONS = ['pause-low-quality'] as const;

type BulkAction = (typeof BULK_ACTIONS)[number];

function isBulkAction(value: FormDataEntryValue | null): value is BulkAction {
  return typeof value === 'string' && BULK_ACTIONS.includes(value as BulkAction);
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const action = formData.get('intent');
  const summary = isBulkAction(action)
    ? pauseLowQualitySources()
    : { status: 'failed' as const, message: 'Invalid bulk action.', changed: 0 };
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', summary.status);
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  applyReturnView(redirectUrl, formData);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
