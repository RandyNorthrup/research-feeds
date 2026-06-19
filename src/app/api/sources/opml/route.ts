import { NextResponse } from 'next/server';

import { rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { appRedirectUrl, applyReturnView } from '@/lib/http/redirect';
import { exportOpml, importOpml } from '@/lib/sources/manage';

const REDIRECT_STATUS = 303;
const OPML_FILENAME = 'research-feeds-sources.opml';

function formPillars(formData: FormData): readonly string[] {
  return formData
    .getAll('pillarSlugs')
    .filter((value): value is string => typeof value === 'string' && value.length > 0);
}

export function GET() {
  return new NextResponse(exportOpml(), {
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'content-disposition': `attachment; filename="${OPML_FILENAME}"`,
    },
  });
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await request.formData();
  const opml = formData.get('opml');
  const summary =
    typeof opml === 'string'
      ? (() => {
          try {
            return importOpml(opml, formPillars(formData));
          } catch (error) {
            return {
              status: 'failed' as const,
              message: error instanceof Error ? error.message : 'Invalid OPML.',
            };
          }
        })()
      : { status: 'failed' as const, message: 'Missing OPML text.' };

  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('source', summary.status);
  redirectUrl.searchParams.set('message', summary.message.slice(0, 180));
  applyReturnView(redirectUrl, formData);
  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
