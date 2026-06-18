import { desc, eq, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { itemEmbeddings, items, itemSimilarities, sources } from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';

const LOCAL_EMBEDDING_MODEL = 'local-token-vector-v1';
const DEFAULT_ITEM_LIMIT = 80;
const DEFAULT_SIMILARITY_LIMIT = 12;
const MAX_ITEM_LIMIT = 200;
const MAX_SIMILARITY_LIMIT = 50;
const MIN_TOKEN_LENGTH = 3;
const MAX_REASON_TERMS = 5;
const MIN_SIMILARITY_SCORE = 48;
const SCORE_MAX = 100;
const EMPTY_COUNT = 0;
const TOKEN_PATTERN = /[a-z0-9][a-z0-9+#.-]*/gi;
const STOP_WORDS = new Set([
  'about',
  'after',
  'again',
  'also',
  'and',
  'from',
  'have',
  'into',
  'more',
  'over',
  'that',
  'their',
  'this',
  'with',
  'your',
]);

type ItemVector = {
  id: string;
  title: string;
  sourceName: string;
  vector: Record<string, number>;
};

export type SimilarityRefreshSummary = {
  itemsEmbedded: number;
  pairsStored: number;
};

export type SimilarItemSummary = {
  itemId: string;
  itemTitle: string;
  similarItemId: string;
  similarTitle: string;
  score: number;
  reason: string;
  updatedAt: string;
};

function tokenize(text: string): readonly string[] {
  return Array.from(text.matchAll(TOKEN_PATTERN))
    .map((match) => match[0].toLowerCase())
    .filter((token) => token.length >= MIN_TOKEN_LENGTH && !STOP_WORDS.has(token));
}

export function buildLocalTokenVector(text: string): Record<string, number> {
  const vector: Record<string, number> = {};
  for (const token of tokenize(text)) {
    vector[token] = (vector[token] ?? EMPTY_COUNT) + 1;
  }

  return vector;
}

function cosineSimilarity(left: Record<string, number>, right: Record<string, number>): number {
  let dot = EMPTY_COUNT;
  let leftMagnitude = EMPTY_COUNT;
  let rightMagnitude = EMPTY_COUNT;

  for (const [token, value] of Object.entries(left)) {
    dot += value * (right[token] ?? EMPTY_COUNT);
    leftMagnitude += value * value;
  }
  for (const value of Object.values(right)) {
    rightMagnitude += value * value;
  }

  if (leftMagnitude === EMPTY_COUNT || rightMagnitude === EMPTY_COUNT) {
    return EMPTY_COUNT;
  }

  return Math.round((dot / Math.sqrt(leftMagnitude * rightMagnitude)) * SCORE_MAX);
}

function sharedTerms(
  left: Record<string, number>,
  right: Record<string, number>,
): readonly string[] {
  return Object.keys(left)
    .filter((token) => right[token] !== undefined)
    .sort(
      (a, b) =>
        (right[b] ?? EMPTY_COUNT) +
        (left[b] ?? EMPTY_COUNT) -
        ((right[a] ?? EMPTY_COUNT) + (left[a] ?? EMPTY_COUNT)),
    )
    .slice(0, MAX_REASON_TERMS);
}

function recentItems(limit: number): readonly ItemVector[] {
  return getDb()
    .select({
      id: items.id,
      title: items.title,
      excerpt: items.excerpt,
      sourceName: sources.name,
    })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .orderBy(desc(items.lastSeenAt))
    .limit(Math.min(Math.max(limit, 1), MAX_ITEM_LIMIT))
    .all()
    .map((row) => ({
      id: row.id,
      title: row.title,
      sourceName: row.sourceName,
      vector: buildLocalTokenVector(`${row.title} ${row.excerpt}`),
    }));
}

export function refreshItemSimilarity(limit = DEFAULT_ITEM_LIMIT): SimilarityRefreshSummary {
  runMigrations();
  const db = getDb();
  const now = new Date().toISOString();
  const rows = recentItems(limit);
  let pairsStored = EMPTY_COUNT;

  for (const row of rows) {
    db.insert(itemEmbeddings)
      .values({
        itemId: row.id,
        model: LOCAL_EMBEDDING_MODEL,
        vectorJson: JSON.stringify(row.vector),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: itemEmbeddings.itemId,
        set: {
          model: LOCAL_EMBEDDING_MODEL,
          vectorJson: JSON.stringify(row.vector),
          updatedAt: now,
        },
      })
      .run();
  }

  for (const row of rows) {
    db.delete(itemSimilarities)
      .where(or(eq(itemSimilarities.itemId, row.id), eq(itemSimilarities.similarItemId, row.id)))
      .run();
  }

  for (let leftIndex = 0; leftIndex < rows.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < rows.length; rightIndex += 1) {
      const left = rows[leftIndex];
      const right = rows[rightIndex];
      if (left === undefined || right === undefined) {
        continue;
      }

      const score = cosineSimilarity(left.vector, right.vector);
      if (score < MIN_SIMILARITY_SCORE) {
        continue;
      }

      const terms = sharedTerms(left.vector, right.vector);
      db.insert(itemSimilarities)
        .values({
          itemId: left.id,
          similarItemId: right.id,
          score,
          reason: terms.length === 0 ? 'local token overlap' : `shared: ${terms.join(', ')}`,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [itemSimilarities.itemId, itemSimilarities.similarItemId],
          set: {
            score,
            reason: terms.length === 0 ? 'local token overlap' : `shared: ${terms.join(', ')}`,
            updatedAt: now,
          },
        })
        .run();
      pairsStored += 1;
    }
  }

  recordMetric('similarity.items_embedded', rows.length, 'items');
  recordMetric('similarity.pairs_stored', pairsStored, 'pairs');
  return { itemsEmbedded: rows.length, pairsStored };
}

export function latestSimilarities(
  limit = DEFAULT_SIMILARITY_LIMIT,
): readonly SimilarItemSummary[] {
  runMigrations();
  const safeLimit = Math.min(Math.max(limit, 1), MAX_SIMILARITY_LIMIT);
  const similarRows = getDb()
    .select({
      itemId: itemSimilarities.itemId,
      similarItemId: itemSimilarities.similarItemId,
      score: itemSimilarities.score,
      reason: itemSimilarities.reason,
      updatedAt: itemSimilarities.updatedAt,
    })
    .from(itemSimilarities)
    .orderBy(desc(itemSimilarities.score), desc(itemSimilarities.updatedAt))
    .limit(safeLimit)
    .all();

  const itemRows = getDb().select({ id: items.id, title: items.title }).from(items).all();
  const titleById = new Map(itemRows.map((row) => [row.id, row.title]));

  return similarRows.map((row) => ({
    itemId: row.itemId,
    itemTitle: titleById.get(row.itemId) ?? row.itemId,
    similarItemId: row.similarItemId,
    similarTitle: titleById.get(row.similarItemId) ?? row.similarItemId,
    score: row.score,
    reason: row.reason,
    updatedAt: row.updatedAt,
  }));
}
