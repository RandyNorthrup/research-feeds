import { describe, expect, it } from 'vitest';
import { ZodError } from 'zod';

import { validateSourceScanResponse } from '@/lib/sources/ai-scan';

describe('source scan response validation', () => {
  it('accepts conservative feed candidates mapped to known areas', () => {
    const parsed = validateSourceScanResponse({
      candidates: [
        {
          title: 'Example Engineering Blog',
          homepage_url: 'https://example.com/blog',
          feed_url: 'https://example.com/feed.xml',
          evidence_url: 'https://example.com/blog',
          pillar_slugs: ['software-engineering'],
          reason: 'Official engineering feed with durable technical posts.',
          confidence: 91,
        },
      ],
      source_removals: [],
    });

    expect(parsed.candidates[0]?.feed_url).toBe('https://example.com/feed.xml');
  });

  it('accepts repeated-failure source removal recommendations', () => {
    const parsed = validateSourceScanResponse({
      candidates: [],
      source_removals: [
        {
          source_id: 'source-with-repeated-failures',
          reason: 'Publisher feed has repeated local fetch failures and no stable public feed.',
        },
      ],
    });

    expect(parsed.source_removals[0]?.source_id).toBe('source-with-repeated-failures');
  });

  it('rejects unknown area slugs and non-url feed fields', () => {
    expect(() =>
      validateSourceScanResponse({
        candidates: [
          {
            title: 'Bad Feed',
            homepage_url: 'not-url',
            feed_url: 'also-not-url',
            evidence_url: 'https://example.com',
            pillar_slugs: ['unknown-area'],
            reason: 'Bad candidate.',
            confidence: 50,
          },
        ],
        source_removals: [],
      }),
    ).toThrow(ZodError);
  });
});
