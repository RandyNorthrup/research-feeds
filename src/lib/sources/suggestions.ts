import crypto from 'node:crypto';

import { desc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { sourceSuggestions } from '@/lib/db/schema';
import { PILLARS } from '@/lib/pillars/catalog';
import { discoverFeeds } from '@/lib/sources/discovery';
import { upsertOwnerSource } from '@/lib/sources/manage';

const SCORE_MIN = 0;
const SCORE_MAX = 100;
const BASE_DISCOVERY_SCORE = 45;
const PILLAR_MATCH_SCORE = 15;
const RSS_HINT_SCORE = 10;
const DEFAULT_SUGGESTION_LIMIT = 10;
const MAX_SUGGESTION_LIMIT = 50;

export type SourceSuggestionSummary = {
  id: string;
  sourceUrl: string;
  title: string;
  homepageUrl: string | null;
  pillarSlugs: readonly string[];
  score: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  evidenceUrl: string | null;
  validationStatus: 'untested' | 'success' | 'failed';
  validationError: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function validPillarSlugs(slugs: readonly string[]): readonly string[] {
  const known = new Set(PILLARS.map((pillar) => pillar.slug));
  const filtered = Array.from(new Set(slugs)).filter((slug) => known.has(slug));
  return filtered.length === 0 ? ['software-engineering'] : filtered;
}

function scoreSuggestion(feed: { title: string; url: string }, pillarSlugs: readonly string[]) {
  const haystack = `${feed.title} ${feed.url}`.toLowerCase();
  const pillarMatches = pillarSlugs.filter((slug) => haystack.includes(slug.replaceAll('-', ' ')));
  const rssHint = haystack.includes('rss') || haystack.includes('atom') ? RSS_HINT_SCORE : 0;
  const score = Math.min(
    SCORE_MAX,
    Math.max(SCORE_MIN, BASE_DISCOVERY_SCORE + pillarMatches.length * PILLAR_MATCH_SCORE + rssHint),
  );
  const reason =
    pillarMatches.length === 0
      ? 'official source discovered for owner review'
      : `matched ${pillarMatches.join(', ')}`;

  return { score, reason };
}

function parsePillars(value: string): readonly string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : [];
  } catch {
    return [];
  }
}

export async function createSourceSuggestions(
  websiteUrl: string,
  pillarSlugs: readonly string[],
): Promise<{ status: 'success' | 'failed'; message: string; created: number }> {
  runMigrations();
  const validPillars = validPillarSlugs(pillarSlugs);
  const discovered = await discoverFeeds(websiteUrl);
  const now = new Date().toISOString();
  let created = 0;

  for (const feed of discovered) {
    const scored = scoreSuggestion(feed, validPillars);
    getDb()
      .insert(sourceSuggestions)
      .values({
        id: crypto.randomUUID(),
        sourceUrl: feed.url,
        title: feed.title,
        homepageUrl: websiteUrl,
        pillarSlugsJson: JSON.stringify(validPillars),
        score: scored.score,
        reason: scored.reason,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    created += 1;
  }

  return created === 0
    ? { status: 'failed', message: 'No official source endpoints discovered.', created }
    : { status: 'success', message: `Created ${created} source suggestions.`, created };
}

export function listSourceSuggestions(
  limit = DEFAULT_SUGGESTION_LIMIT,
): readonly SourceSuggestionSummary[] {
  runMigrations();
  const safeLimit = Math.min(Math.max(limit, 1), MAX_SUGGESTION_LIMIT);
  return getDb()
    .select({
      id: sourceSuggestions.id,
      sourceUrl: sourceSuggestions.sourceUrl,
      title: sourceSuggestions.title,
      homepageUrl: sourceSuggestions.homepageUrl,
      pillarSlugsJson: sourceSuggestions.pillarSlugsJson,
      score: sourceSuggestions.score,
      reason: sourceSuggestions.reason,
      status: sourceSuggestions.status,
      evidenceUrl: sourceSuggestions.evidenceUrl,
      validationStatus: sourceSuggestions.validationStatus,
      validationError: sourceSuggestions.validationError,
      verifiedAt: sourceSuggestions.verifiedAt,
      createdAt: sourceSuggestions.createdAt,
      updatedAt: sourceSuggestions.updatedAt,
    })
    .from(sourceSuggestions)
    .orderBy(desc(sourceSuggestions.createdAt))
    .limit(safeLimit)
    .all()
    .map((row) => ({
      id: row.id,
      sourceUrl: row.sourceUrl,
      title: row.title,
      homepageUrl: row.homepageUrl,
      pillarSlugs: parsePillars(row.pillarSlugsJson),
      score: row.score,
      reason: row.reason,
      status: row.status,
      evidenceUrl: row.evidenceUrl,
      validationStatus: row.validationStatus,
      validationError: row.validationError,
      verifiedAt: row.verifiedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    }));
}

function getSourceSuggestion(suggestionId: string): SourceSuggestionSummary | null {
  const row =
    getDb()
      .select({
        id: sourceSuggestions.id,
        sourceUrl: sourceSuggestions.sourceUrl,
        title: sourceSuggestions.title,
        homepageUrl: sourceSuggestions.homepageUrl,
        pillarSlugsJson: sourceSuggestions.pillarSlugsJson,
        score: sourceSuggestions.score,
        reason: sourceSuggestions.reason,
        status: sourceSuggestions.status,
        evidenceUrl: sourceSuggestions.evidenceUrl,
        validationStatus: sourceSuggestions.validationStatus,
        validationError: sourceSuggestions.validationError,
        verifiedAt: sourceSuggestions.verifiedAt,
        createdAt: sourceSuggestions.createdAt,
        updatedAt: sourceSuggestions.updatedAt,
      })
      .from(sourceSuggestions)
      .where(eq(sourceSuggestions.id, suggestionId))
      .get() ?? null;
  if (row === null) {
    return null;
  }

  return {
    id: row.id,
    sourceUrl: row.sourceUrl,
    title: row.title,
    homepageUrl: row.homepageUrl,
    pillarSlugs: parsePillars(row.pillarSlugsJson),
    score: row.score,
    reason: row.reason,
    status: row.status,
    evidenceUrl: row.evidenceUrl,
    validationStatus: row.validationStatus,
    validationError: row.validationError,
    verifiedAt: row.verifiedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function approveSourceSuggestion(suggestionId: string): {
  status: 'success' | 'failed';
  message: string;
} {
  runMigrations();
  const suggestion = getSourceSuggestion(suggestionId);
  if (suggestion === null) {
    return { status: 'failed', message: 'Suggestion not found.' };
  }

  const saved = upsertOwnerSource({
    name: suggestion.title,
    url: suggestion.sourceUrl,
    homepageUrl: suggestion.homepageUrl,
    description: suggestion.reason,
    pillarSlugs: suggestion.pillarSlugs,
  });
  if (saved.status === 'success') {
    getDb()
      .update(sourceSuggestions)
      .set({ status: 'approved', updatedAt: new Date().toISOString() })
      .where(eq(sourceSuggestions.id, suggestionId))
      .run();
  }

  return saved;
}

export function rejectSourceSuggestion(suggestionId: string): {
  status: 'success' | 'failed';
  message: string;
} {
  runMigrations();
  const result = getDb()
    .update(sourceSuggestions)
    .set({ status: 'rejected', updatedAt: new Date().toISOString() })
    .where(eq(sourceSuggestions.id, suggestionId))
    .run();

  return result.changes > 0
    ? { status: 'success', message: 'Suggestion rejected.' }
    : { status: 'failed', message: 'Suggestion not found.' };
}
