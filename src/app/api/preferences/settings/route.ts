import { NextResponse } from 'next/server';

import { testConfiguredOpenAiApiKey } from '@/lib/ai/key-test';
import {
  clearStoredOpenAiApiKey,
  getAppSettings,
  saveOpenAiApiKey,
  setDailyRefreshSchedule,
  setKeywordPillarFallbackEnabled,
  type PreferenceMutationSummary,
} from '@/lib/dashboard/preferences';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const SETTINGS_ACTIONS = [
  'update-refresh-schedule',
  'update-classification',
  'save-openai-key',
  'test-openai-key',
  'clear-openai-key',
] as const;

type SettingsAction = (typeof SETTINGS_ACTIONS)[number];

function isSettingsAction(value: FormDataEntryValue | null): value is SettingsAction {
  return typeof value === 'string' && SETTINGS_ACTIONS.includes(value as SettingsAction);
}

function redirectFromForm(
  request: Request,
  formData: FormData,
  summary: PreferenceMutationSummary,
): NextResponse {
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('prefs', summary.status);
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  applyReturnView(redirectUrl, formData);
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

function formBoolean(formData: FormData, name: string): boolean {
  return formData.getAll(name).includes('true');
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const action = formData.get('intent');

  if (!isSettingsAction(action)) {
    return redirectFromForm(request, formData, {
      status: 'failed',
      message: 'Invalid settings action.',
    });
  }

  if (action === 'save-openai-key') {
    const apiKey = formData.get('openAiApiKey');
    const saveSummary = saveOpenAiApiKey(typeof apiKey === 'string' ? apiKey : '');
    if (saveSummary.status === 'failed') {
      return redirectFromForm(request, formData, saveSummary);
    }

    return redirectFromForm(request, formData, await testConfiguredOpenAiApiKey());
  }

  if (action === 'test-openai-key') {
    return redirectFromForm(request, formData, await testConfiguredOpenAiApiKey());
  }

  if (action === 'clear-openai-key') {
    return redirectFromForm(request, formData, clearStoredOpenAiApiKey());
  }

  if (action === 'update-refresh-schedule') {
    const dailyRefreshTime = formData.get('dailyRefreshTime');
    const dailyRefreshTimeZone = formData.get('dailyRefreshTimeZone');
    return redirectFromForm(
      request,
      formData,
      setDailyRefreshSchedule(
        typeof dailyRefreshTime === 'string' ? dailyRefreshTime : '',
        typeof dailyRefreshTimeZone === 'string' ? dailyRefreshTimeZone : '',
      ),
    );
  }

  return redirectFromForm(
    request,
    formData,
    setKeywordPillarFallbackEnabled(formBoolean(formData, 'keywordPillarFallbackEnabled')),
  );
}

export function GET() {
  return NextResponse.json({ settings: getAppSettings() });
}
