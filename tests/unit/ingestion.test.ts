import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchFeedSource, parseRetryAfterMs } from '@/lib/ingestion/feed-adapter';
import { canonicalizeUrl, excerptFrom, scorePillars } from '@/lib/ingestion/normalize';
import {
  isBlockedResolvedAddress,
  SourceUrlValidationError,
  validateOfficialSourceUrl,
} from '@/lib/sources/validation';

const lookupMock = vi.hoisted(() => vi.fn());

vi.mock('node:dns/promises', () => ({
  lookup: lookupMock,
}));

const SOURCE_PILLAR_SCORE = 100;
const PUBLIC_TEST_RECORDS = [{ address: '93.184.216.34', family: 4 }];

beforeEach(() => {
  lookupMock.mockResolvedValue(PUBLIC_TEST_RECORDS);
});

afterEach(() => {
  lookupMock.mockReset();
  vi.unstubAllGlobals();
});

describe('source URL validation', () => {
  it('accepts official https source URLs', () => {
    expect(validateOfficialSourceUrl('https://journals.plos.org/plosone/feed/atom').hostname).toBe(
      'journals.plos.org',
    );
  });

  it('rejects localhost and private addresses', () => {
    expect(() => validateOfficialSourceUrl('http://localhost/feed.xml')).toThrow(
      SourceUrlValidationError,
    );
    expect(() => validateOfficialSourceUrl('http://192.168.1.10/feed.xml')).toThrow(
      SourceUrlValidationError,
    );
  });

  it('rejects resolved private and reserved addresses', () => {
    expect(isBlockedResolvedAddress('10.0.0.1')).toBe(true);
    expect(isBlockedResolvedAddress('100.64.1.1')).toBe(true);
    expect(isBlockedResolvedAddress('198.18.0.1')).toBe(true);
    expect(isBlockedResolvedAddress('224.0.0.1')).toBe(true);
    expect(isBlockedResolvedAddress('fd00::1')).toBe(true);
    expect(isBlockedResolvedAddress('93.184.216.34')).toBe(false);
  });
});

describe('item normalization', () => {
  it('removes tracking params from canonical URLs', () => {
    expect(canonicalizeUrl('https://example.com/post?utm_source=test&b=2&a=1#top')).toBe(
      'https://example.com/post?a=1&b=2',
    );
  });

  it('converts html snippets to bounded plain text', () => {
    expect(excerptFrom('<p>Hello <strong>world</strong></p>')).toBe('Hello world');
  });

  it('uses source pillars without keyword expansion by default', () => {
    const scores = scorePillars(
      ['software-engineering'],
      'New TypeScript framework',
      'Architecture and code quality notes',
    );

    expect(scores).toEqual([{ pillarSlug: 'software-engineering', score: SOURCE_PILLAR_SCORE }]);
  });

  it('can add keyword fallback pillars when the setting is enabled', () => {
    const scores = scorePillars(
      ['software-engineering'],
      'New neural network model',
      'Training dataset and evaluation notes',
      { keywordFallbackEnabled: true },
    );

    expect(scores.map((score) => score.pillarSlug)).toContain('software-engineering');
    expect(scores.map((score) => score.pillarSlug)).toContain('machine-learning');
  });

  it('normalizes official bioRxiv API records into research items', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            collection: [
              {
                title: 'Synthetic biology assay for microbial control',
                doi: '10.1101/2026.06.18.123456',
                version: '2',
                authors: 'Doe J; Roe R',
                date: '2026-06-18',
                abstract: '<p>Preprint abstract with assay details.</p>',
                category: 'synthetic biology',
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      ),
    );

    const items = await fetchFeedSource({
      id: 'biorxiv-latest-api',
      name: 'bioRxiv API - Recent Preprints',
      url: 'https://api.biorxiv.org/details/biorxiv/30d/0/json',
      kind: 'biorxiv',
      pillarSlugs: ['biology-biotech'],
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      sourceId: 'biorxiv-latest-api',
      title: 'Synthetic biology assay for microbial control',
      url: 'https://www.biorxiv.org/content/10.1101/2026.06.18.123456v2',
      author: 'Doe J; Roe R',
      excerpt: 'Preprint abstract with assay details.',
      publishedAt: '2026-06-18T00:00:00.000Z',
    });
    expect(items[0]?.pillarScores.map((score) => score.pillarSlug)).toContain('biology-biotech');
  });

  it('repairs official RSS with bare ampersands in text fields', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(
          `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Copernicus fixture</title>
    <item>
      <title>Fast & efficient model</title>
      <link>https://doi.org/10.5194/gmd-fixture</link>
      <guid>https://doi.org/10.5194/gmd-fixture</guid>
      <description>Model is fast & efficient for climate simulation.</description>
      <pubDate>Fri, 19 Jun 2026 07:30:05 +0200</pubDate>
    </item>
  </channel>
</rss>`,
          { status: 200, headers: { 'content-type': 'application/rss+xml' } },
        ),
      ),
    );

    const items = await fetchFeedSource({
      id: 'copernicus-gmd',
      name: 'Geoscientific Model Development',
      url: 'https://gmd.copernicus.org/xml/rss2_0.xml',
      kind: 'rss',
      pillarSlugs: ['earth-geoscience'],
    });

    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Fast & efficient model',
      excerpt: 'Model is fast & efficient for climate simulation.',
      canonicalUrl: 'https://doi.org/10.5194/gmd-fixture',
    });
  });
});

describe('feed fetch metadata', () => {
  it('parses Retry-After seconds and HTTP dates', () => {
    const now = new Date('2026-06-19T00:00:00.000Z');

    expect(parseRetryAfterMs('120', now)).toBe(120_000);
    expect(parseRetryAfterMs('Fri, 19 Jun 2026 00:02:00 GMT', now)).toBe(120_000);
    expect(parseRetryAfterMs('not a date', now)).toBeNull();
  });
});
