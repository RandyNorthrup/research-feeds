import crypto from 'node:crypto';

import { desc } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { appMetrics } from '@/lib/db/schema';

const DEFAULT_METRIC_LIMIT = 20;
const MAX_METRIC_LIMIT = 100;

export type MetricSummary = {
  id: string;
  name: string;
  value: number;
  unit: string;
  dimensions: Record<string, string | number | boolean>;
  recordedAt: string;
};

export function recordMetric(
  name: string,
  value: number,
  unit: string,
  dimensions: Record<string, string | number | boolean> = {},
): void {
  runMigrations();
  getDb()
    .insert(appMetrics)
    .values({
      id: crypto.randomUUID(),
      name,
      value: Math.round(value),
      unit,
      dimensionsJson: JSON.stringify(dimensions),
      recordedAt: new Date().toISOString(),
    })
    .run();
}

export function latestMetrics(limit = DEFAULT_METRIC_LIMIT): readonly MetricSummary[] {
  runMigrations();
  const safeLimit = Math.min(Math.max(limit, 1), MAX_METRIC_LIMIT);
  return getDb()
    .select({
      id: appMetrics.id,
      name: appMetrics.name,
      value: appMetrics.value,
      unit: appMetrics.unit,
      dimensionsJson: appMetrics.dimensionsJson,
      recordedAt: appMetrics.recordedAt,
    })
    .from(appMetrics)
    .orderBy(desc(appMetrics.recordedAt))
    .limit(safeLimit)
    .all()
    .map((row) => ({
      id: row.id,
      name: row.name,
      value: row.value,
      unit: row.unit,
      dimensions: parseMetricDimensions(row.dimensionsJson),
      recordedAt: row.recordedAt,
    }));
}

function parseMetricDimensions(value: string): Record<string, string | number | boolean> {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(parsed).filter(
        (entry): entry is [string, string | number | boolean] =>
          typeof entry[1] === 'string' ||
          typeof entry[1] === 'number' ||
          typeof entry[1] === 'boolean',
      ),
    );
  } catch {
    return {};
  }
}
