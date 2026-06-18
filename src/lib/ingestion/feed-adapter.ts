import Parser from 'rss-parser';

import { validatePublicFeedUrl } from '@/lib/sources/validation';

import { canonicalizeUrl, excerptFrom, scorePillars, stableId } from './normalize';
import type { FeedSource, NormalizedItem } from './types';

const FETCH_TIMEOUT_MS = 15_000;
const MAX_ITEMS_PER_SOURCE = 30;
const USER_AGENT = 'InTheKnow/0.1 (+https://localhost)';

type CustomFeed = {
  title?: string;
};

type CustomItem = {
  title?: string;
  link?: string;
  guid?: string;
  creator?: string;
  author?: string;
  isoDate?: string;
  pubDate?: string;
  contentSnippet?: string;
  content?: string;
  summary?: string;
};

type FetchFeedSourceOptions = {
  keywordFallbackEnabled?: boolean;
};

const parser = new Parser<CustomFeed, CustomItem>({
  timeout: FETCH_TIMEOUT_MS,
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
  },
});

function itemUrl(item: CustomItem): string | null {
  return item.link ?? item.guid ?? null;
}

function itemPublishedAt(item: CustomItem): string | null {
  const rawDate = item.isoDate ?? item.pubDate;
  if (rawDate === undefined) {
    return null;
  }

  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

export async function fetchFeedSource(
  source: FeedSource,
  options: FetchFeedSourceOptions = {},
): Promise<readonly NormalizedItem[]> {
  validatePublicFeedUrl(source.url);
  const feed = await parser.parseURL(source.url);
  const items: NormalizedItem[] = [];

  for (const item of feed.items.slice(0, MAX_ITEMS_PER_SOURCE)) {
    const url = itemUrl(item);
    const title = item.title?.trim();

    if (url === null || title === undefined || title.length === 0) {
      continue;
    }

    const canonicalUrl = canonicalizeUrl(url);
    const excerpt = excerptFrom(item.contentSnippet ?? item.summary ?? item.content);

    items.push({
      sourceId: source.id,
      title,
      url,
      canonicalUrl,
      author: item.creator ?? item.author ?? null,
      excerpt,
      publishedAt: itemPublishedAt(item),
      pillarScores: scorePillars(source.pillarSlugs, title, excerpt, options),
    });
  }

  return items.filter((item) => stableId(item.canonicalUrl).length > 0);
}
