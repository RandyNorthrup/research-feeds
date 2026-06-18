import crypto from 'node:crypto';

import { PILLARS } from '@/lib/pillars/catalog';

import type { ItemPillarScore } from './types';

const HASH_ALGORITHM = 'sha256';
const ID_LENGTH = 32;
const MAX_EXCERPT_LENGTH = 480;
const TRACKING_PARAM_PREFIXES = ['utm_'];
const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref']);
const HTML_TAG_PATTERN = /<[^>]*>/g;
const WHITESPACE_PATTERN = /\s+/g;
const MIN_KEYWORD_SCORE = 1;
const FALLBACK_SOURCE_SCORE = 1;

export function stableId(input: string): string {
  return crypto.createHash(HASH_ALGORITHM).update(input).digest('hex').slice(0, ID_LENGTH);
}

export function canonicalizeUrl(rawUrl: string): string {
  const url = new URL(rawUrl);
  url.hash = '';

  for (const key of Array.from(url.searchParams.keys())) {
    if (
      TRACKING_PARAMS.has(key) ||
      TRACKING_PARAM_PREFIXES.some((prefix) => key.startsWith(prefix))
    ) {
      url.searchParams.delete(key);
    }
  }

  url.searchParams.sort();
  return url.toString();
}

function plainText(input: string | undefined): string {
  return (input ?? '').replace(HTML_TAG_PATTERN, ' ').replace(WHITESPACE_PATTERN, ' ').trim();
}

export function excerptFrom(input: string | undefined): string {
  const text = plainText(input);
  if (text.length <= MAX_EXCERPT_LENGTH) {
    return text;
  }

  return `${text.slice(0, MAX_EXCERPT_LENGTH).trim()}...`;
}

export function scorePillars(
  sourcePillars: readonly string[],
  title: string,
  excerpt: string,
): readonly ItemPillarScore[] {
  const haystack = `${title} ${excerpt}`.toLowerCase();
  const scores = PILLARS.map((pillar) => {
    const keywordScore = pillar.keywords.reduce((total, keyword) => {
      return haystack.includes(keyword.toLowerCase()) ? total + MIN_KEYWORD_SCORE : total;
    }, 0);
    const sourceScore = sourcePillars.includes(pillar.slug) ? FALLBACK_SOURCE_SCORE : 0;

    return {
      pillarSlug: pillar.slug,
      score: keywordScore + sourceScore,
    };
  })
    .filter((score) => score.score > 0)
    .sort((left, right) => right.score - left.score);

  if (scores.length > 0) {
    return scores;
  }

  return sourcePillars.map((pillarSlug) => ({
    pillarSlug,
    score: FALLBACK_SOURCE_SCORE,
  }));
}
