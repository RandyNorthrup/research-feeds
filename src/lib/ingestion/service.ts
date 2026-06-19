import crypto from 'node:crypto';

import { and, eq, isNull, lt, lte, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import {
  ingestionRuns,
  itemPillars,
  items,
  sourceHealth,
  sourcePillars,
  sources,
} from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';
import { getAppSettings } from '@/lib/dashboard/preferences';
import { seedSources } from '@/lib/sources/seed';

import { FeedFetchError, fetchFeedSource } from './feed-adapter';
import { stableId } from './normalize';
import type { FeedSource, IngestionSummary, NormalizedItem, SourceFetchResult } from './types';

const CONCURRENCY_LIMIT = 4;
const INITIAL_COUNT = 0;
const SUCCESS_INCREMENT = 1;
const BASE_FAILURE_COOLDOWN_MINUTES = 15;
const MAX_FAILURE_COOLDOWN_MINUTES = 360;
const MINUTES_TO_MS = 60_000;
const RETRY_AFTER_BUFFER_MS = 60_000;

type SourceRow = {
  id: string;
  name: string;
  url: string;
  kind: FeedSource['kind'];
};

type SourcePillarRow = {
  sourceId: string;
  pillarSlug: string;
};

function hostnameFor(source: FeedSource): string {
  return new URL(source.url).hostname.toLowerCase();
}

function nextHostLimitedBatch(sourcesToBatch: readonly FeedSource[]): {
  batch: readonly FeedSource[];
  remaining: readonly FeedSource[];
} {
  const hosts = new Set<string>();
  const batch: FeedSource[] = [];
  const remaining: FeedSource[] = [];

  for (const source of sourcesToBatch) {
    const hostname = hostnameFor(source);
    if (batch.length < CONCURRENCY_LIMIT && !hosts.has(hostname)) {
      hosts.add(hostname);
      batch.push(source);
      continue;
    }

    remaining.push(source);
  }

  return { batch, remaining };
}

function mapSources(
  rows: readonly SourceRow[],
  pillarRows: readonly SourcePillarRow[],
): readonly FeedSource[] {
  return rows.map((source) => ({
    ...source,
    pillarSlugs: pillarRows
      .filter((pillar) => pillar.sourceId === source.id)
      .map((pillar) => pillar.pillarSlug),
  }));
}

function getEnabledSources(pillarSlugs?: readonly string[]): readonly FeedSource[] {
  seedSources();
  const db = getDb();
  const now = new Date().toISOString();
  const sourceRows = db
    .select({
      id: sources.id,
      name: sources.name,
      url: sources.url,
      kind: sources.kind,
    })
    .from(sources)
    .where(
      and(
        eq(sources.isEnabled, true),
        or(isNull(sources.cooldownUntil), lte(sources.cooldownUntil, now)),
      ),
    )
    .all();

  const pillarRows = db
    .select({
      sourceId: sourcePillars.sourceId,
      pillarSlug: sourcePillars.pillarSlug,
    })
    .from(sourcePillars)
    .all();

  const mappedSources = mapSources(sourceRows, pillarRows);
  if (pillarSlugs === undefined) {
    return mappedSources;
  }

  if (pillarSlugs.length === 0) {
    return [];
  }

  const requested = new Set(pillarSlugs);
  return mappedSources.filter((source) =>
    source.pillarSlugs.some((pillarSlug) => requested.has(pillarSlug)),
  );
}

function insertItem(item: NormalizedItem, fetchedAt: string): boolean {
  const db = getDb();
  const itemId = stableId(item.canonicalUrl);
  const result = db
    .insert(items)
    .values({
      id: itemId,
      sourceId: item.sourceId,
      title: item.title,
      url: item.url,
      canonicalUrl: item.canonicalUrl,
      author: item.author,
      excerpt: item.excerpt,
      publishedAt: item.publishedAt,
      firstSeenAt: fetchedAt,
      lastSeenAt: fetchedAt,
    })
    .onConflictDoUpdate({
      target: items.canonicalUrl,
      set: {
        title: item.title,
        url: item.url,
        author: item.author,
        excerpt: item.excerpt,
        publishedAt: item.publishedAt,
        lastSeenAt: fetchedAt,
      },
    })
    .run();

  db.delete(itemPillars).where(eq(itemPillars.itemId, itemId)).run();
  for (const pillarScore of item.pillarScores) {
    db.insert(itemPillars)
      .values({
        itemId,
        pillarSlug: pillarScore.pillarSlug,
        score: pillarScore.score,
      })
      .onConflictDoUpdate({
        target: [itemPillars.itemId, itemPillars.pillarSlug],
        set: { score: pillarScore.score },
      })
      .run();
  }

  return result.changes > 0;
}

function markSourceSuccess(sourceId: string, fetchedAt: string, itemCount: number): void {
  const db = getDb();
  db.update(sources)
    .set({ cooldownUntil: null, updatedAt: fetchedAt })
    .where(eq(sources.id, sourceId))
    .run();

  db.update(sourceHealth)
    .set({
      lastFetchedAt: fetchedAt,
      lastSuccessAt: fetchedAt,
      lastStatus: 'success',
      lastError: null,
      consecutiveFailures: INITIAL_COUNT,
      itemsSeen: itemCount,
    })
    .where(eq(sourceHealth.sourceId, sourceId))
    .run();
}

function markSourceFailure(
  sourceId: string,
  fetchedAt: string,
  errorMessage: string,
  retryAfterMs: number | null,
): void {
  const db = getDb();
  const existing = db
    .select({ consecutiveFailures: sourceHealth.consecutiveFailures })
    .from(sourceHealth)
    .where(eq(sourceHealth.sourceId, sourceId))
    .get();

  const consecutiveFailures = (existing?.consecutiveFailures ?? INITIAL_COUNT) + SUCCESS_INCREMENT;
  const cooldownMinutes = Math.min(
    BASE_FAILURE_COOLDOWN_MINUTES *
      2 ** Math.max(consecutiveFailures - SUCCESS_INCREMENT, INITIAL_COUNT),
    MAX_FAILURE_COOLDOWN_MINUTES,
  );
  const exponentialCooldownUntil = new Date(
    new Date(fetchedAt).getTime() + cooldownMinutes * MINUTES_TO_MS,
  ).getTime();
  const retryAfterCooldownUntil =
    retryAfterMs === null
      ? INITIAL_COUNT
      : new Date(fetchedAt).getTime() + retryAfterMs + RETRY_AFTER_BUFFER_MS;
  const cooldownUntil = new Date(
    Math.max(exponentialCooldownUntil, retryAfterCooldownUntil),
  ).toISOString();

  db.update(sources)
    .set({ cooldownUntil, updatedAt: fetchedAt })
    .where(eq(sources.id, sourceId))
    .run();

  db.update(sourceHealth)
    .set({
      lastFetchedAt: fetchedAt,
      lastStatus: 'failed',
      lastError: errorMessage,
      consecutiveFailures,
    })
    .where(eq(sourceHealth.sourceId, sourceId))
    .run();
}

async function ingestOneSource(
  source: FeedSource,
  fetchedAt: string,
  options: { keywordFallbackEnabled: boolean },
): Promise<SourceFetchResult> {
  try {
    const fetchedItems = await fetchFeedSource(source, {
      keywordFallbackEnabled: options.keywordFallbackEnabled,
    });
    for (const item of fetchedItems) {
      insertItem(item, fetchedAt);
    }
    markSourceSuccess(source.id, fetchedAt, fetchedItems.length);

    return {
      sourceId: source.id,
      ok: true,
      itemCount: fetchedItems.length,
      errorMessage: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown source fetch error';
    const retryAfterMs = error instanceof FeedFetchError ? error.retryAfterMs : null;
    markSourceFailure(source.id, fetchedAt, message, retryAfterMs);

    return {
      sourceId: source.id,
      ok: false,
      itemCount: INITIAL_COUNT,
      errorMessage: `${source.name}: ${message}`,
    };
  }
}

export async function ingestSources(
  options: {
    pillarSlugs?: readonly string[];
  } = {},
): Promise<IngestionSummary> {
  const db = getDb();
  const runId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const appSettings = getAppSettings();
  const selectedSources = getEnabledSources(options.pillarSlugs);

  db.insert(ingestionRuns)
    .values({
      id: runId,
      startedAt,
      finishedAt: null,
      status: 'running',
      sourcesAttempted: selectedSources.length,
      sourcesSucceeded: INITIAL_COUNT,
      itemsFound: INITIAL_COUNT,
      itemsInserted: INITIAL_COUNT,
      errorMessage: null,
    })
    .run();

  const beforeCount = db.select({ id: items.id }).from(items).all().length;
  const results: SourceFetchResult[] = [];
  let remainingSources = [...selectedSources];
  while (remainingSources.length > INITIAL_COUNT) {
    const { batch, remaining } = nextHostLimitedBatch(remainingSources);
    results.push(
      ...(await Promise.all(
        batch.map((source) =>
          ingestOneSource(source, startedAt, {
            keywordFallbackEnabled: appSettings.keywordPillarFallbackEnabled,
          }),
        ),
      )),
    );
    remainingSources = [...remaining];
  }
  const afterCount = db.select({ id: items.id }).from(items).all().length;

  const sourcesSucceeded = results.filter((result) => result.ok).length;
  const itemsFound = results.reduce((total, result) => total + result.itemCount, INITIAL_COUNT);
  const itemsInserted = Math.max(afterCount - beforeCount, INITIAL_COUNT);
  const errors = results
    .map((result) => result.errorMessage)
    .filter((message): message is string => message !== null);
  const status = errors.length === 0 ? 'success' : sourcesSucceeded > 0 ? 'partial' : 'failed';
  const finishedAt = new Date().toISOString();

  db.update(ingestionRuns)
    .set({
      finishedAt,
      status,
      sourcesSucceeded,
      itemsFound,
      itemsInserted,
      errorMessage: errors.join('\n') || null,
    })
    .where(eq(ingestionRuns.id, runId))
    .run();

  recordMetric('ingest.sources_attempted', selectedSources.length, 'sources', { status });
  recordMetric('ingest.sources_succeeded', sourcesSucceeded, 'sources', { status });
  recordMetric('ingest.items_found', itemsFound, 'items', { status });
  recordMetric('ingest.items_inserted', itemsInserted, 'items', { status });

  return {
    runId,
    status,
    sourcesAttempted: selectedSources.length,
    sourcesSucceeded,
    itemsFound,
    itemsInserted,
    errors,
  };
}

export function pruneOldItems(retentionDays: number): number {
  seedSources();
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1_000).toISOString();
  return getDb().delete(items).where(lt(items.lastSeenAt, cutoff)).run().changes;
}
