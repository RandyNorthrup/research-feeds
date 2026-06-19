import { NextResponse } from 'next/server';

import { generateArticleSummary, getArticleSummary } from '@/lib/ai/article-summary';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;
const MESSAGE_MAX_LENGTH = 180;

function summaryPayload(summary: NonNullable<ReturnType<typeof getArticleSummary>>) {
  return {
    itemId: summary.itemId,
    title: summary.title,
    tldr: summary.tldr,
    generatedAt: summary.generatedAt,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Article summary failed.';
}

function formText(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === 'string' && value.length > 0 ? value : null;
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
  const wantsJson = request.headers.get('accept')?.includes('application/json') ?? false;
  const itemId = formText(formData, 'itemId');
  const force = formBoolean(formData, 'force');

  if (itemId === null) {
    return NextResponse.json({ error: 'Missing itemId.' }, { status: 400 });
  }

  try {
    const summary = force ? null : getArticleSummary(itemId);
    const generatedSummary = summary ?? (await generateArticleSummary(itemId));
    if (wantsJson) {
      return NextResponse.json({ summary: summaryPayload(generatedSummary) });
    }

    const redirectUrl = appRedirectUrl(request);
    redirectUrl.searchParams.set('summary', 'success');
    redirectUrl.searchParams.set('item', itemId);
    return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
  } catch (error) {
    const message = errorMessage(error);
    if (wantsJson) {
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const redirectUrl = appRedirectUrl(request);
    redirectUrl.searchParams.set('summary', 'failed');
    redirectUrl.searchParams.set('message', message.slice(0, MESSAGE_MAX_LENGTH));
    return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
  }
}

export function GET(request: Request) {
  const itemId = new URL(request.url).searchParams.get('itemId');
  if (itemId === null) {
    return NextResponse.json({ error: 'Missing itemId.' }, { status: 400 });
  }

  const summary = getArticleSummary(itemId);
  if (summary === null) {
    return NextResponse.json({ error: 'Summary not found.' }, { status: 404 });
  }

  return NextResponse.json({ summary: summaryPayload(summary) });
}
