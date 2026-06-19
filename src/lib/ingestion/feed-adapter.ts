import Parser from 'rss-parser';

import { validatePublicFeedUrl } from '@/lib/sources/validation';

import { canonicalizeUrl, excerptFrom, scorePillars, stableId } from './normalize';
import type { FeedSource, NormalizedItem } from './types';

const FETCH_TIMEOUT_MS = 15_000;
const MAX_FEED_BYTES = 3_000_000;
const MAX_ITEMS_PER_SOURCE = 30;
const USER_AGENT = 'InTheKnow/0.1 (+https://localhost)';
const RETRY_AFTER_SECONDS_PATTERN = /^\d+$/;
const MS_PER_SECOND = 1_000;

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
});

export class FeedFetchError extends Error {
  public constructor(
    message: string,
    public readonly status: number | null,
    public readonly retryAfterMs: number | null,
  ) {
    super(message);
    this.name = 'FeedFetchError';
  }
}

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

export function parseRetryAfterMs(value: string | null, now = new Date()): number | null {
  if (value === null) {
    return null;
  }

  const normalized = value.trim();
  if (RETRY_AFTER_SECONDS_PATTERN.test(normalized)) {
    return Number.parseInt(normalized, 10) * MS_PER_SECOND;
  }

  const retryAt = new Date(normalized).getTime();
  if (Number.isNaN(retryAt)) {
    return null;
  }

  return Math.max(0, retryAt - now.getTime());
}

async function fetchFeedXml(url: URL): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });

    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
      throw new FeedFetchError(`Status code ${response.status}`, response.status, retryAfterMs);
    }

    const xml = await response.text();
    return xml.slice(0, MAX_FEED_BYTES);
  } catch (error) {
    if (error instanceof FeedFetchError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Unknown feed fetch error';
    throw new FeedFetchError(message, null, null);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchFeedSource(
  source: FeedSource,
  options: FetchFeedSourceOptions = {},
): Promise<readonly NormalizedItem[]> {
  const sourceUrl = validatePublicFeedUrl(source.url);
  const feedXml = await fetchFeedXml(sourceUrl);
  const feed = await parser.parseString(feedXml);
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
