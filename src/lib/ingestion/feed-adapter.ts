import Parser from 'rss-parser';

import { fetchPublicResource } from '@/lib/http/public-fetch';

import { canonicalizeUrl, excerptFrom, scorePillars, stableId } from './normalize';
import type { FeedSource, NormalizedItem } from './types';

const FETCH_TIMEOUT_MS = 15_000;
const MAX_FEED_BYTES = 3_000_000;
const MAX_ITEMS_PER_SOURCE = 30;
const USER_AGENT = 'ResearchFeeds/0.1 (+https://localhost)';
const RETRY_AFTER_SECONDS_PATTERN = /^\d+$/;
const MS_PER_SECOND = 1_000;
const PREPRINT_VERSION_FALLBACK = '1';
const NAMED_ENTITY_PATTERN = /&(?:#\d+|#x[\da-fA-F]+|[a-zA-Z][\w.-]*);/g;
const BARE_AMPERSAND_PATTERN = /&/g;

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

type PreprintServerKind = Extract<FeedSource['kind'], 'biorxiv' | 'medrxiv'>;

type PreprintApiRecord = {
  title?: string;
  doi?: string;
  version?: string;
  authors?: string;
  date?: string;
  abstract?: string;
  category?: string;
};

type PreprintApiResponse = {
  collection?: PreprintApiRecord[];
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
  try {
    const response = await fetchPublicResource(
      url,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept:
            'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      },
      FETCH_TIMEOUT_MS,
    );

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
  }
}

async function fetchJson(url: URL): Promise<unknown> {
  try {
    const response = await fetchPublicResource(
      url,
      {
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
      },
      FETCH_TIMEOUT_MS,
    );

    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(response.headers.get('retry-after'));
      throw new FeedFetchError(`Status code ${response.status}`, response.status, retryAfterMs);
    }

    return JSON.parse((await response.text()).slice(0, MAX_FEED_BYTES));
  } catch (error) {
    if (error instanceof FeedFetchError) {
      throw error;
    }

    const message = error instanceof Error ? error.message : 'Unknown source API fetch error';
    throw new FeedFetchError(message, null, null);
  }
}

function preserveXmlEntity(entity: string): string {
  return entity;
}

function escapeBareAmpersands(xml: string): string {
  const placeholders: string[] = [];
  const placeholderPrefix = `__RESEARCH_FEEDS_ENTITY_${Date.now()}_`;
  const protectedXml = xml.replace(NAMED_ENTITY_PATTERN, (entity) => {
    const placeholder = `${placeholderPrefix}${placeholders.length}__`;
    placeholders.push(entity);
    return placeholder;
  });
  const escapedXml = protectedXml.replace(BARE_AMPERSAND_PATTERN, '&amp;');

  return placeholders.reduce(
    (current, entity, index) =>
      current.replaceAll(`${placeholderPrefix}${index}__`, preserveXmlEntity(entity)),
    escapedXml,
  );
}

async function parseFeedString(feedXml: string) {
  try {
    return await parser.parseString(feedXml);
  } catch (error) {
    const repairedXml = escapeBareAmpersands(feedXml);
    if (repairedXml === feedXml) {
      throw error;
    }

    return await parser.parseString(repairedXml);
  }
}

async function fetchParsedFeedSource(
  source: FeedSource,
  options: FetchFeedSourceOptions = {},
): Promise<readonly NormalizedItem[]> {
  const sourceUrl = new URL(source.url);
  const feedXml = await fetchFeedXml(sourceUrl);
  const feed = await parseFeedString(feedXml);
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

function preprintBaseUrl(kind: PreprintServerKind): string {
  return kind === 'biorxiv' ? 'https://www.biorxiv.org/content' : 'https://www.medrxiv.org/content';
}

function preprintArticleUrl(kind: PreprintServerKind, doi: string, version: string): string {
  return `${preprintBaseUrl(kind)}/${doi}v${version}`;
}

function preprintPublishedAt(value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return parsed.toISOString();
}

async function fetchPreprintApiSource(
  source: FeedSource,
  options: FetchFeedSourceOptions = {},
): Promise<readonly NormalizedItem[]> {
  const sourceUrl = new URL(source.url);
  const payload = (await fetchJson(sourceUrl)) as PreprintApiResponse;
  const records = Array.isArray(payload.collection) ? payload.collection : [];
  const items: NormalizedItem[] = [];

  for (const record of records.slice(0, MAX_ITEMS_PER_SOURCE)) {
    const doi = record.doi?.trim();
    const title = record.title?.trim();
    if (doi === undefined || doi.length === 0 || title === undefined || title.length === 0) {
      continue;
    }

    const version = record.version?.trim() || PREPRINT_VERSION_FALLBACK;
    const url = preprintArticleUrl(source.kind as PreprintServerKind, doi, version);
    const excerpt = excerptFrom(record.abstract);
    const category = record.category?.trim();

    items.push({
      sourceId: source.id,
      title,
      url,
      canonicalUrl: canonicalizeUrl(url),
      author: record.authors?.trim() || null,
      excerpt,
      publishedAt: preprintPublishedAt(record.date),
      pillarScores: scorePillars(
        source.pillarSlugs,
        category === undefined || category.length === 0 ? title : `${title} ${category}`,
        excerpt,
        options,
      ),
    });
  }

  return items.filter((item) => stableId(item.canonicalUrl).length > 0);
}

export async function fetchFeedSource(
  source: FeedSource,
  options: FetchFeedSourceOptions = {},
): Promise<readonly NormalizedItem[]> {
  if (source.kind === 'biorxiv' || source.kind === 'medrxiv') {
    return fetchPreprintApiSource(source, options);
  }

  return fetchParsedFeedSource(source, options);
}
