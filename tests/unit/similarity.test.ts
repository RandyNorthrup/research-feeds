import { describe, expect, it } from 'vitest';

import { buildLocalTokenVector } from '@/lib/ai/similarity';

describe('local similarity vector', () => {
  it('normalizes repeated meaningful tokens and drops short stop words', () => {
    const vector = buildLocalTokenVector('AI agents and AI code review workflows');

    expect(vector.ai).toBeUndefined();
    expect(vector.and).toBeUndefined();
    expect(vector.agents).toBe(1);
    expect(vector.code).toBe(1);
    expect(vector.review).toBe(1);
    expect(vector.workflows).toBe(1);
  });
});
