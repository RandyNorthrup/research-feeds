import { NextResponse } from 'next/server';

import {
  activateFavoriteList,
  deleteFavoriteList,
  listFavoriteLists,
  saveFavoriteList,
  type PreferenceMutationSummary,
} from '@/lib/dashboard/preferences';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const FAVORITE_ACTIONS = ['save', 'activate', 'delete'] as const;

type FavoriteAction = (typeof FAVORITE_ACTIONS)[number];

function isFavoriteAction(value: FormDataEntryValue | null): value is FavoriteAction {
  return typeof value === 'string' && FAVORITE_ACTIONS.includes(value as FavoriteAction);
}

function formText(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === 'string' ? value : '';
}

function formPillars(formData: FormData): readonly string[] {
  return formData
    .getAll('pillarSlugs')
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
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

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const action = formData.get('intent');

  if (!isFavoriteAction(action)) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Invalid favorite action.',
    });
  }

  if (action === 'save') {
    return redirectFromForm(
      request,
      formData,
      saveFavoriteList({
        name: formText(formData, 'name'),
        description: formText(formData, 'description'),
        pillarSlugs: formPillars(formData),
        makeActive: formText(formData, 'makeActive') !== 'false',
      }),
    );
  }

  const listId = formText(formData, 'listId');
  if (listId.length === 0) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Missing favorite list id.',
    });
  }

  return redirectFromForm(
    request,
    formData,
    action === 'activate' ? activateFavoriteList(listId) : deleteFavoriteList(listId),
  );
}

export function GET() {
  return NextResponse.json({ favoriteLists: listFavoriteLists() });
}
