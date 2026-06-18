import { describe, expect, it } from 'vitest';

import { canonicalizeUrl, excerptFrom, scorePillars } from '@/lib/ingestion/normalize';
import { SourceUrlValidationError, validatePublicFeedUrl } from '@/lib/sources/validation';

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

  it('scores matching pillars from keywords and source defaults', () => {
    const scores = scorePillars(
      ['software-engineering'],
      'New TypeScript framework',
      'Architecture and code quality notes',
    );

    expect(scores[0]?.pillarSlug).toBe('software-engineering');
    expect(scores[0]?.score).toBeGreaterThan(1);
  });
});
