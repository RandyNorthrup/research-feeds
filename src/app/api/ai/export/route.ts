import { NextResponse } from 'next/server';

import {
  createContentDraftBundle,
  getContentExport,
  latestContentExports,
} from '@/lib/ai/prompt-tools';
import { appRedirectUrl } from '@/lib/http/redirect';

const REDIRECT_STATUS = 303;

function filenameFrom(title: string): string {
  return `${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.md`;
}

export function GET(request: Request) {
  const url = new URL(request.url);
  const exportId = url.searchParams.get('id');
  if (exportId === null) {
    return NextResponse.json({ exports: latestContentExports() });
  }

  const contentExport = getContentExport(exportId);
  if (contentExport === null) {
    return NextResponse.json({ error: 'Export not found.' }, { status: 404 });
  }

  return new NextResponse(contentExport.body, {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${filenameFrom(contentExport.title)}"`,
    },
  });
}

export function POST(request: Request) {
  const contentExport = createContentDraftBundle();
  const redirectUrl = appRedirectUrl(request);
  redirectUrl.searchParams.set('ai', 'success');
  redirectUrl.searchParams.set('scored', '0');
  redirectUrl.searchParams.set('export', contentExport.id);

  return NextResponse.redirect(redirectUrl, REDIRECT_STATUS);
}
