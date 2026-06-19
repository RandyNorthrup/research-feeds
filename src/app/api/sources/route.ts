import { NextResponse } from 'next/server';

import { getSourceCatalog } from '@/lib/dashboard/data';
import {
  removeOwnerSource,
  setSourceEnabled,
  testSource,
  upsertOwnerSource,
  type SourceMutationSummary,
} from '@/lib/sources/manage';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const SOURCE_ACTIONS = ['create', 'enable', 'disable', 'remove', 'test'] as const;

type SourceAction = (typeof SOURCE_ACTIONS)[number];

function isSourceAction(value: FormDataEntryValue | null): value is SourceAction {
  return typeof value === 'string' && SOURCE_ACTIONS.includes(value as SourceAction);
}

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function formTextOrNull(formData: FormData, name: string): string | null {
  const value = formText(formData, name).trim();
  return value.length === 0 ? null : value;
}

function formPillars(formData: FormData): readonly string[] {
  return formData
    .getAll('pillarSlugs')
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

function redirectFromForm(
  request: Request,
  formData: FormData,
  summary: SourceMutationSummary,
): NextResponse {
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', summary.status);
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  const returnPillars = formTextOrNull(formData, 'returnPillars');
  if (returnPillars !== null) {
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

  if (!isSourceAction(action)) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Invalid source action.',
    });
  }

  try {
    if (action === 'create') {
      return redirectFromForm(
        request,
        formData,
        upsertOwnerSource({
          name: formText(formData, 'name'),
          url: formText(formData, 'url'),
          homepageUrl: formTextOrNull(formData, 'homepageUrl'),
          description: formTextOrNull(formData, 'description'),
          pillarSlugs: formPillars(formData),
        }),
      );
    }

    const sourceId = formTextOrNull(formData, 'sourceId');
    if (sourceId === null) {
      return redirectFromForm(request, formData, {
        status: 'failed',
        message: 'Missing source id.',
      });
    }

    if (action === 'enable') {
      return redirectFromForm(request, formData, setSourceEnabled(sourceId, true));
    }

    if (action === 'disable') {
      return redirectFromForm(request, formData, setSourceEnabled(sourceId, false));
    }

    if (action === 'remove') {
      return redirectFromForm(request, formData, removeOwnerSource(sourceId));
    }

    const testSummary = await testSource(sourceId);
    return redirectFromForm(request, formData, {
      status: testSummary.status,
      message: testSummary.message,
    });
  } catch (error) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: error instanceof Error ? error.message : 'Unknown source action error.',
    });
  }
}

export function GET() {
  return NextResponse.json({ sources: getSourceCatalog() });
}
