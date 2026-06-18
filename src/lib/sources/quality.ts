import { desc, eq, inArray, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { items, sourceHealth, sourceQualitySnapshots, sources } from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';
import { seedSources } from '@/lib/sources/seed';

const SCORE_MIN = 0;
const SCORE_MAX = 100;
const FAILURE_PENALTY = 20;
const FAILURE_PAUSE_THRESHOLD = 3;
const WATCH_SCORE_THRESHOLD = 65;
const PAUSE_SCORE_THRESHOLD = 30;
const ZERO_ITEM_PENALTY = 15;
const MS_PER_DAY = 24 * 60 * 60 * 1_000;
const STALE_PAUSE_DAYS = 45;
const NEVER_FETCHED_STALE_SCORE = 80;
const WATCH_STALE_SCORE_THRESHOLD = 35;
const DEFAULT_SNAPSHOT_LIMIT = 30;
const MAX_SNAPSHOT_LIMIT = 200;

export type SourceQualitySummary = {
  sourceId: string;
  sourceName: string;
  isEnabled: boolean;
  qualityScore: number;
  staleScore: number;
  recommendation: 'keep' | 'watch' | 'pause' | 'review';
  reason: string;
  computedAt: string;
};

export type SourceQualityRefreshSummary = {
  computed: number;
  keep: number;
  watch: number;
  review: number;
  pause: number;
};

export type BulkSourceSummary = {
  status: 'success' | 'failed';
  message: string;
  changed: number;
};

function clampScore(value: number): number {
  return Math.min(Math.max(Math.round(value), SCORE_MIN), SCORE_MAX);
}

function staleScore(lastSuccessAt: string | null, nowMs: number): number {
  if (lastSuccessAt === null) {
    return NEVER_FETCHED_STALE_SCORE;
  }

  const ageDays = Math.floor((nowMs - new Date(lastSuccessAt).getTime()) / MS_PER_DAY);
  if (!Number.isFinite(ageDays) || ageDays <= 0) {
    return SCORE_MIN;
  }

  return clampScore((ageDays / STALE_PAUSE_DAYS) * SCORE_MAX);
}

function recommendationFor(input: {
  lastStatus: 'never' | 'success' | 'failed';
  consecutiveFailures: number;
  qualityScore: number;
  staleScore: number;
}): SourceQualitySummary['recommendation'] {
  if (
    input.consecutiveFailures >= FAILURE_PAUSE_THRESHOLD ||
    input.qualityScore <= PAUSE_SCORE_THRESHOLD ||
    input.staleScore >= SCORE_MAX
  ) {
    return 'pause';
  }

  if (input.lastStatus === 'never' || input.staleScore >= NEVER_FETCHED_STALE_SCORE) {
    return 'review';
  }

  if (
    input.qualityScore <= WATCH_SCORE_THRESHOLD ||
    input.staleScore >= WATCH_STALE_SCORE_THRESHOLD
  ) {
    return 'watch';
  }

  return 'keep';
}

function reasonFor(input: {
  lastStatus: 'never' | 'success' | 'failed';
  consecutiveFailures: number;
  itemCount: number;
  staleScore: number;
  recommendation: SourceQualitySummary['recommendation'];
}): string {
  const reasons: string[] = [];
  if (input.lastStatus === 'never') {
    reasons.push('not fetched yet');
  }
  if (input.consecutiveFailures > 0) {
    reasons.push(`${input.consecutiveFailures} consecutive failures`);
  }
  if (input.itemCount === 0) {
    reasons.push('no retained items');
  }
  if (input.staleScore >= NEVER_FETCHED_STALE_SCORE) {
    reasons.push('stale feed');
  }

  return reasons.length === 0 ? `recommendation: ${input.recommendation}` : reasons.join(', ');
}

export function refreshSourceQualitySnapshots(): SourceQualityRefreshSummary {
  runMigrations();
  seedSources();
  const db = getDb();
  const now = new Date();
  const computedAt = now.toISOString();
  const nowMs = now.getTime();
  const rows = db
    .select({
      sourceId: sources.id,
      sourceName: sources.name,
      isEnabled: sources.isEnabled,
      lastStatus: sourceHealth.lastStatus,
      lastSuccessAt: sourceHealth.lastSuccessAt,
      consecutiveFailures: sourceHealth.consecutiveFailures,
      itemCount: sql<number>`count(${items.id})`,
    })
    .from(sources)
    .leftJoin(sourceHealth, eq(sources.id, sourceHealth.sourceId))
    .leftJoin(items, eq(sources.id, items.sourceId))
    .groupBy(sources.id)
    .all();

  const totals: SourceQualityRefreshSummary = {
    computed: rows.length,
    keep: 0,
    watch: 0,
    review: 0,
    pause: 0,
  };

  for (const row of rows) {
    const lastStatus = row.lastStatus ?? 'never';
    const consecutiveFailures = row.consecutiveFailures ?? 0;
    const sourceStaleScore = staleScore(row.lastSuccessAt, nowMs);
    const failurePenalty = consecutiveFailures * FAILURE_PENALTY;
    const itemPenalty = row.itemCount === 0 ? ZERO_ITEM_PENALTY : 0;
    const qualityScore = clampScore(SCORE_MAX - failurePenalty - sourceStaleScore - itemPenalty);
    const recommendation = recommendationFor({
      lastStatus,
      consecutiveFailures,
      qualityScore,
      staleScore: sourceStaleScore,
    });
    const reason = reasonFor({
      lastStatus,
      consecutiveFailures,
      itemCount: row.itemCount,
      staleScore: sourceStaleScore,
      recommendation,
    });

    db.insert(sourceQualitySnapshots)
      .values({
        sourceId: row.sourceId,
        qualityScore,
        staleScore: sourceStaleScore,
        recommendation,
        reason,
        computedAt,
      })
      .onConflictDoUpdate({
        target: sourceQualitySnapshots.sourceId,
        set: {
          qualityScore,
          staleScore: sourceStaleScore,
          recommendation,
          reason,
          computedAt,
        },
      })
      .run();
    totals[recommendation] += 1;
  }

  recordMetric('source_quality.computed', rows.length, 'sources');
  return totals;
}

export function listSourceQualitySnapshots(
  limit = DEFAULT_SNAPSHOT_LIMIT,
): readonly SourceQualitySummary[] {
  runMigrations();
  seedSources();
  const safeLimit = Math.min(Math.max(limit, 1), MAX_SNAPSHOT_LIMIT);
  return getDb()
    .select({
      sourceId: sourceQualitySnapshots.sourceId,
      sourceName: sources.name,
      isEnabled: sources.isEnabled,
      qualityScore: sourceQualitySnapshots.qualityScore,
      staleScore: sourceQualitySnapshots.staleScore,
      recommendation: sourceQualitySnapshots.recommendation,
      reason: sourceQualitySnapshots.reason,
      computedAt: sourceQualitySnapshots.computedAt,
    })
    .from(sourceQualitySnapshots)
    .innerJoin(sources, eq(sourceQualitySnapshots.sourceId, sources.id))
    .orderBy(desc(sourceQualitySnapshots.computedAt), sourceQualitySnapshots.qualityScore)
    .limit(safeLimit)
    .all();
}

export function pauseLowQualitySources(): BulkSourceSummary {
  runMigrations();
  const rows = getDb()
    .select({ sourceId: sourceQualitySnapshots.sourceId })
    .from(sourceQualitySnapshots)
    .where(eq(sourceQualitySnapshots.recommendation, 'pause'))
    .all();

  const sourceIds = rows.map((row) => row.sourceId);
  if (sourceIds.length === 0) {
    return { status: 'success', message: 'No pause recommendations found.', changed: 0 };
  }

  const result = getDb()
    .update(sources)
    .set({ isEnabled: false, updatedAt: new Date().toISOString() })
    .where(inArray(sources.id, sourceIds))
    .run();
  recordMetric('source_quality.paused', result.changes, 'sources');

  return {
    status: 'success',
    message: `Paused ${result.changes} low-quality sources.`,
    changed: result.changes,
  };
}
