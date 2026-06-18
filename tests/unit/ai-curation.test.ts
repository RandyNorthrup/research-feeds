import { describe, expect, it } from 'vitest';

import { validateCuratedResponse } from '@/lib/ai/curation';

const VALID_RESPONSE = {
  items: [
    {
      item_id: 'item-1',
      relevance_score: 90,
      novelty_score: 80,
      quality_score: 85,
      final_score: 88,
      confidence: 82,
      pillar_slugs: ['artificial-intelligence'],
      why_shown: 'Matches the selected AI pillar.',
    },
  ],
};

describe('AI curation schema', () => {
  it('accepts schema-valid curation responses', () => {
    expect(validateCuratedResponse(VALID_RESPONSE).items[0]?.item_id).toBe('item-1');
  });

  it('rejects non-classification fields', () => {
    expect(() =>
      validateCuratedResponse({
        items: [
          {
            ...VALID_RESPONSE.items[0],
            summary: 'No summary field belongs in pillar classification.',
          },
        ],
      }),
    ).toThrow();
  });

  it('rejects unknown pillar slugs', () => {
    expect(() =>
      validateCuratedResponse({
        items: [
          {
            ...VALID_RESPONSE.items[0],
            pillar_slugs: ['unknown-pillar'],
          },
        ],
      }),
    ).toThrow();
  });
});
