import { describe, expect, it } from 'vitest';

import { validateCuratedResponseForEval } from '@/lib/ai/curation';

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
      summary: 'A concise source-backed summary.',
      key_points: ['Useful signal'],
      risk_flags: [],
      content_ideas: ['Write a private note.'],
    },
  ],
  clusters: [
    {
      title: 'AI updates',
      summary: 'Related AI signals.',
      why_matters: 'It may affect tooling choices.',
      item_ids: ['item-1'],
      pillar_slugs: ['artificial-intelligence'],
      content_ideas: [],
    },
  ],
  daily_brief: {
    title: 'Brief',
    summary: 'One useful AI update.',
    highlights: ['AI signal found.'],
    next_actions: [],
    content_ideas: [],
  },
};

describe('AI curation schema', () => {
  it('accepts schema-valid curation responses', () => {
    expect(validateCuratedResponseForEval(VALID_RESPONSE).items[0]?.item_id).toBe('item-1');
  });

  it('rejects curation responses missing required sections', () => {
    expect(() => validateCuratedResponseForEval({ items: [] })).toThrow();
  });
});
