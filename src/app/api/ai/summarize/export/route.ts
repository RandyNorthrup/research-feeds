import { NextResponse } from 'next/server';

import { articleSummaryExportFilename, getArticleSummary } from '@/lib/ai/article-summary';

export function GET(request: Request) {
  const itemId = new URL(request.url).searchParams.get('itemId');
  if (itemId === null) {
    return NextResponse.json({ error: 'Missing itemId.' }, { status: 400 });
  }

  const summary = getArticleSummary(itemId);
  if (summary === null) {
    return NextResponse.json({ error: 'Summary not found.' }, { status: 404 });
  }

  return new NextResponse(summary.summaryHtml, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'content-disposition': `attachment; filename="${articleSummaryExportFilename(summary)}"`,
    },
  });
}
