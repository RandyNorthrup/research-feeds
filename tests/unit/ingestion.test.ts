import { describe, expect, it } from 'vitest';

import { parseRetryAfterMs } from '@/lib/ingestion/feed-adapter';
import { canonicalizeUrl, excerptFrom, scorePillars } from '@/lib/ingestion/normalize';
import { SourceUrlValidationError, validatePublicFeedUrl } from '@/lib/sources/validation';

const SOURCE_PILLAR_SCORE = 100;

describe('feed URL validation', () => {
  it('accepts public https feed URLs', () => {
    expect(validatePublicFeedUrl('https://www.reddit.com/r/programming/.rss').hostname).toBe(
      'www.reddit.com',
    );
  });

  it('rejects localhost and private addresses', () => {
    expect(() => validatePublicFeedUrl('http://localhost/feed.xml')).toThrow(
      SourceUrlValidationError,
    );
    expect(() => validatePublicFeedUrl('http://192.168.1.10/feed.xml')).toThrow(
      SourceUrlValidationError,
    );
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
      'New TypeScript framework',
      'Architecture and code quality notes',
      { keywordFallbackEnabled: true },
    );

    expect(scores.map((score) => score.pillarSlug)).toContain('software-engineering');
    expect(scores.map((score) => score.pillarSlug)).toContain('web-development');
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
