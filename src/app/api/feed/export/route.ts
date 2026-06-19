import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';

import { APP_NAME } from '@/lib/constants';
import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiArticleSummaries, itemPillars, items, sources } from '@/lib/db/schema';
import { seedSources } from '@/lib/sources/seed';

const HTML_CONTENT_TYPE = 'text/html; charset=utf-8';
const MAX_FILENAME_SLUG_LENGTH = 80;
const FILE_NAME_CHARS_PATTERN = /[^a-z0-9]+/gi;
const EMPTY_COUNT = 0;

type FeedExportItem = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  publishedAt: string | null;
  pillarSlugs: readonly string[];
  articleSummary: {
    tldr: string;
    generatedAt: string;
  } | null;
};

type FeedExportItemRow = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  publishedAt: string | null;
  pillarSlug: string | null;
  articleSummaryTldr: string | null;
  articleSummaryGeneratedAt: string | null;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replaceAll('`', '&#96;');
}

function filenameSlug(title: string): string {
  const slug = title
    .trim()
    .replace(FILE_NAME_CHARS_PATTERN, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, MAX_FILENAME_SLUG_LENGTH);

  return slug.length === EMPTY_COUNT ? 'feed-item' : slug;
}

function itemRows(itemId: string): readonly FeedExportItemRow[] {
  return getDb()
    .select({
      id: items.id,
      title: items.title,
      url: items.url,
      sourceName: sources.name,
      excerpt: items.excerpt,
      publishedAt: items.publishedAt,
      pillarSlug: itemPillars.pillarSlug,
      articleSummaryTldr: aiArticleSummaries.tldr,
      articleSummaryGeneratedAt: aiArticleSummaries.generatedAt,
    })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .leftJoin(itemPillars, eq(items.id, itemPillars.itemId))
    .leftJoin(aiArticleSummaries, eq(items.id, aiArticleSummaries.itemId))
    .where(eq(items.id, itemId))
    .all();
}

function formItem(rows: readonly FeedExportItemRow[]): FeedExportItem | null {
  const first = rows[0];
  if (first === undefined) {
    return null;
  }

  return {
    id: first.id,
    title: first.title,
    url: first.url,
    sourceName: first.sourceName,
    excerpt: first.excerpt,
    publishedAt: first.publishedAt,
    pillarSlugs: Array.from(
      new Set(rows.map((row) => row.pillarSlug).filter((slug): slug is string => slug !== null)),
    ),
    articleSummary:
      first.articleSummaryTldr === null || first.articleSummaryGeneratedAt === null
        ? null
        : {
            tldr: first.articleSummaryTldr,
            generatedAt: first.articleSummaryGeneratedAt,
          },
  };
}

function feedExportItem(itemId: string): FeedExportItem | null {
  runMigrations();
  seedSources();
  return formItem(itemRows(itemId));
}

function areaLabel(item: FeedExportItem): string {
  return item.pillarSlugs.length === EMPTY_COUNT ? 'No areas' : item.pillarSlugs.join(' · ');
}

function itemExportHtml(item: FeedExportItem): string {
  const generatedAt = new Date().toISOString();
  const publishedMarkup =
    item.publishedAt === null
      ? ''
      : `<p class="meta">Published ${escapeHtml(item.publishedAt)}</p>`;
  const summaryMarkup =
    item.articleSummary === null
      ? ''
      : `<section class="summary"><h2>TLDR</h2><p>${escapeHtml(item.articleSummary.tldr)}</p></section>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(item.title)} - ${APP_NAME}</title>
  <style>
    body { color: #151923; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; line-height: 1.5; margin: 2rem auto; max-width: 52rem; padding: 0 1rem; }
    header { border-bottom: 1px solid #cfd6e3; margin-bottom: 1.5rem; padding-bottom: 1rem; }
    h1 { font-size: 1.7rem; line-height: 1.2; margin: 0.35rem 0 0.75rem; }
    h2 { font-size: 1rem; margin: 0; }
    a { color: #0b6fae; }
    .source, .areas, .meta { color: #475367; font-size: 0.9rem; margin: 0; }
    .article-url { margin: 0 0 1rem; overflow-wrap: anywhere; }
    .summary { background: #f4f6fa; border: 1px solid #cfd6e3; border-radius: 8px; margin: 1rem 0; padding: 0.85rem 1rem; }
    .summary p { margin: 0.35rem 0 0; }
  </style>
</head>
<body>
  <header>
    <p class="meta">${APP_NAME} feed item exported ${escapeHtml(generatedAt)}</p>
    <p class="source">${escapeHtml(item.sourceName)}</p>
    <h1><a href="${escapeAttribute(item.url)}" rel="noreferrer">${escapeHtml(item.title)}</a></h1>
    <p class="article-url"><a href="${escapeAttribute(item.url)}" rel="noreferrer">${escapeHtml(item.url)}</a></p>
    ${publishedMarkup}
  </header>
  <main>
    <p>${escapeHtml(item.excerpt)}</p>
    ${summaryMarkup}
    <p class="areas">${escapeHtml(areaLabel(item))}</p>
  </main>
</body>
</html>`;
}

function itemIdFromRequest(request: Request): string | null {
  const itemId = new URL(request.url).searchParams.get('itemId');
  return itemId === null || itemId.trim().length === EMPTY_COUNT ? null : itemId.trim();
}

export function GET(request: Request) {
  const itemId = itemIdFromRequest(request);
  if (itemId === null) {
    return NextResponse.json({ error: 'Missing itemId.' }, { status: 400 });
  }

  const item = feedExportItem(itemId);
  if (item === null) {
    return NextResponse.json({ error: 'Feed item not found.' }, { status: 404 });
  }

  return new NextResponse(itemExportHtml(item), {
    headers: {
      'content-type': HTML_CONTENT_TYPE,
      'content-disposition': `attachment; filename="research-feeds-${filenameSlug(item.title)}.html"`,
    },
  });
}
