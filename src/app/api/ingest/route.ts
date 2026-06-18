import { NextResponse } from 'next/server';

import { runAiCuration } from '@/lib/ai/curation';
import { getEnv } from '@/lib/config/env';
import { getAppSettings } from '@/lib/dashboard/preferences';
import { appRedirectUrl } from '@/lib/http/redirect';
import { ingestSources, pruneOldItems } from '@/lib/ingestion/service';
import { PILLARS } from '@/lib/pillars/catalog';

const REDIRECT_STATUS = 303;
const EMPTY_PILLARS_PARAM = 'none';

function pillarSlugsFromFormValue(
  rawPillars: FormDataEntryValue | null,
): readonly string[] | undefined {
  if (typeof rawPillars !== 'string') {
    return undefined;
  }

  if (rawPillars === EMPTY_PILLARS_PARAM || rawPillars.length === 0) {
    return [];
  }

  const knownPillars = new Set(PILLARS.map((pillar) => pillar.slug));
  return rawPillars.split(',').filter((pillarSlug) => knownPillars.has(pillarSlug));
}

async function maybeRunAiCuration() {
  return getAppSettings().openAiApiKeyReady ? await runAiCuration() : null;
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const pillarSlugs = pillarSlugsFromFormValue(formData.get('pillars'));
  const summary =
    pillarSlugs === undefined ? await ingestSources() : await ingestSources({ pillarSlugs });
  pruneOldItems(getEnv().RETENTION_DAYS);
  const aiSummary = await maybeRunAiCuration();

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ingest', summary.status);
  redirectUrl.searchParams.set('found', String(summary.itemsFound));
  if (aiSummary !== null) {
    redirectUrl.searchParams.set('ai', aiSummary.status);
    redirectUrl.searchParams.set('scored', String(aiSummary.itemsScored));
  }

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export async function GET() {
  const summary = await ingestSources();
  pruneOldItems(getEnv().RETENTION_DAYS);
  const aiSummary = await maybeRunAiCuration();

  return NextResponse.json({ ...summary, ai: aiSummary });
}
