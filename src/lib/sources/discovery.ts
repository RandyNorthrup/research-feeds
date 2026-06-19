import * as cheerio from 'cheerio';

import { validateOfficialSourceUrl } from '@/lib/sources/validation';

const DISCOVERY_TIMEOUT_MS = 15_000;
const MAX_HTML_BYTES = 1_000_000;
const MAX_DISCOVERED_FEEDS = 10;
const FEED_MIME_TYPES = new Set([
  'application/rss+xml',
  'application/atom+xml',
  'application/feed+json',
  'text/xml',
]);

export type DiscoveredFeed = {
  title: string;
  url: string;
  type: string;
};

function isFeedType(value: string): boolean {
  const normalized = value.toLowerCase().split(';')[0]?.trim() ?? '';
  return (
    FEED_MIME_TYPES.has(normalized) || normalized.includes('rss') || normalized.includes('atom')
  );
}

async function fetchHtml(url: URL): Promise<string> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'text/html,application/xhtml+xml',
        'user-agent': 'InTheKnowBot/0.1 (+local personal feed discovery)',
      },
    });

    if (!response.ok) {
      throw new Error(`Discovery request failed with status ${response.status}`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('html')) {
      throw new Error(
        `Discovery URL did not return HTML: ${contentType || 'unknown content type'}`,
      );
    }

    const html = await response.text();
    return html.slice(0, MAX_HTML_BYTES);
  } finally {
    clearTimeout(timeout);
  }
}

export async function discoverFeeds(rawUrl: string): Promise<readonly DiscoveredFeed[]> {
  const pageUrl = validateOfficialSourceUrl(rawUrl);
  const html = await fetchHtml(pageUrl);
  const $ = cheerio.load(html);
  const feeds = new Map<string, DiscoveredFeed>();

  $('link[rel][href]').each((_, element) => {
    const rel = ($(element).attr('rel') ?? '').toLowerCase();
    const type = $(element).attr('type') ?? '';
    const href = $(element).attr('href');
    if (!rel.includes('alternate') || href === undefined || !isFeedType(type)) {
      return;
    }

    try {
      const feedUrl = validateOfficialSourceUrl(new URL(href, pageUrl).toString()).toString();
      feeds.set(feedUrl, {
        title: $(element).attr('title')?.trim() || $('title').first().text().trim() || feedUrl,
        url: feedUrl,
        type: type || 'feed',
      });
    } catch {
      // Ignore malformed or private alternate links; the caller gets the valid public set.
    }
  });

  return Array.from(feeds.values()).slice(0, MAX_DISCOVERED_FEEDS);
}
