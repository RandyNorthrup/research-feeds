import { NextResponse } from 'next/server';

import { getEnv } from '@/lib/config/env';
import { methodNotAllowed, rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl } from '@/lib/http/redirect';
import { ingestSources, pruneOldItems } from '@/lib/ingestion/service';
import { PILLARS } from '@/lib/pillars/catalog';

const REDIRECT_STATUS = 303;
const EMPTY_PILLARS_PARAM = 'none';

function wantsJson(request: Request): boolean {
  return request.headers.get('accept')?.includes('application/json') ?? false;
}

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

async function ingestAndPrune(pillarSlugs?: readonly string[]) {
  const summary =
    pillarSlugs === undefined ? await ingestSources() : await ingestSources({ pillarSlugs });
  pruneOldItems(getEnv().RETENTION_DAYS);

  return summary;
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  if (wantsJson(request)) {
    return NextResponse.json(await ingestAndPrune());
  }

  const formData = await request.formData();
  const pillarSlugs = pillarSlugsFromFormValue(formData.get('pillars'));
  const summary = await ingestAndPrune(pillarSlugs);

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ingest', summary.status);
  redirectUrl.searchParams.set('found', String(summary.itemsFound));

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}

export function GET() {
  return methodNotAllowed('POST');
}
