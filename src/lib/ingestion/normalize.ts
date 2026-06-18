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
const SOURCE_PILLAR_SCORE = 100;
const KEYWORD_SOURCE_BOOST = 8;
const KEYWORD_FALLBACK_BASE_SCORE = 45;
const KEYWORD_FALLBACK_MATCH_SCORE = 5;

type ScorePillarOptions = {
  keywordFallbackEnabled?: boolean;
};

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
  options: ScorePillarOptions = {},
): readonly ItemPillarScore[] {
  const scores = new Map<string, number>(
    sourcePillars.map((pillarSlug) => [pillarSlug, SOURCE_PILLAR_SCORE] as const),
  );
  if (options.keywordFallbackEnabled !== true) {
    return Array.from(scores.entries()).map(([pillarSlug, score]) => ({ pillarSlug, score }));
  }

  const haystack = `${title} ${excerpt}`.toLowerCase();
  for (const pillar of PILLARS) {
    const keywordMatches = pillar.keywords.filter((keyword) =>
      haystack.includes(keyword.toLowerCase()),
    ).length;
    if (keywordMatches === 0) {
      continue;
    }

    const currentScore = scores.get(pillar.slug);
    const keywordScore =
      currentScore === undefined
        ? KEYWORD_FALLBACK_BASE_SCORE + keywordMatches * KEYWORD_FALLBACK_MATCH_SCORE
        : currentScore + keywordMatches * KEYWORD_SOURCE_BOOST;
    scores.set(pillar.slug, keywordScore);
  }

  return Array.from(scores.entries())
    .map(([pillarSlug, score]) => ({ pillarSlug, score }))
    .sort((left, right) => right.score - left.score);
}
