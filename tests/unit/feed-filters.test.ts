import { describe, expect, it } from 'vitest';

import {
  normalizeFeedPage,
  normalizeFeedPageSize,
  normalizeSearchKeywords,
} from '@/lib/dashboard/data';

describe('feed filter normalization', () => {
  it('accepts supported page sizes and rejects arbitrary limits', () => {
    expect(normalizeFeedPageSize('10')).toBe(10);
    expect(normalizeFeedPageSize('500')).toBe(500);
    expect(normalizeFeedPageSize('1000')).toBe(1000);
    expect(normalizeFeedPageSize('999')).toBe(20);
    expect(normalizeFeedPageSize(undefined)).toBe(20);
  });

  it('normalizes page numbers', () => {
    expect(normalizeFeedPage('3')).toBe(3);
    expect(normalizeFeedPage('0')).toBe(1);
    expect(normalizeFeedPage('nope')).toBe(1);
  });

  it('dedupes and trims search keywords', () => {
    expect(normalizeSearchKeywords(' AI, machine   learning ', ['ai', 'security'])).toEqual([
      'ai',
      'machine learning',
      'security',
    ]);
  });
});
