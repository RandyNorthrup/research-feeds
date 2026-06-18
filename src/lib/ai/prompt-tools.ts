import crypto from 'node:crypto';

import { desc, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import {
  aiClusterSummaries,
  aiDailyBriefs,
  contentExports,
  items,
  ownerFeedback,
  promptComparisons,
  promptVersions,
  sources,
} from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';

const DEFAULT_HISTORY_LIMIT = 5;
const DEFAULT_EXPORT_LIMIT = 5;
const MAX_HISTORY_LIMIT = 20;
const SAVED_ACTION = 'save';
const ISO_DATE_LENGTH = 10;
const WORD_PATTERN = /[a-z0-9][a-z0-9-]*/gi;

export type PromptComparisonSummary = {
  id: string;
  status: 'success' | 'failed';
  summary: string;
  createdAt: string;
};

export type BriefHistoryEntry = {
  runId: string;
  generatedForDate: string;
  title: string;
  summary: string;
};

export type ContentExportSummary = {
  id: string;
  kind: 'markdown_bundle';
  title: string;
  body: string;
  createdAt: string;
};

function safeLimit(limit: number): number {
  return Math.min(Math.max(limit, 1), MAX_HISTORY_LIMIT);
}

function tokenSet(text: string): Set<string> {
  return new Set(Array.from(text.matchAll(WORD_PATTERN)).map((match) => match[0].toLowerCase()));
}

function diffPromptText(
  left: string,
  right: string,
): { added: readonly string[]; removed: readonly string[] } {
  const leftTokens = tokenSet(left);
  const rightTokens = tokenSet(right);

  return {
    added: Array.from(rightTokens)
      .filter((token) => !leftTokens.has(token))
      .sort(),
    removed: Array.from(leftTokens)
      .filter((token) => !rightTokens.has(token))
      .sort(),
  };
}

export function comparePromptVersions(): PromptComparisonSummary {
  runMigrations();
  const now = new Date().toISOString();
  const versions = getDb()
    .select({
      id: promptVersions.id,
      instructions: promptVersions.instructions,
    })
    .from(promptVersions)
    .orderBy(desc(promptVersions.createdAt))
    .limit(2)
    .all();

  const id = crypto.randomUUID();
  if (versions.length === 0 || versions[0] === undefined) {
    const summary = 'No prompt versions have been recorded yet.';
    getDb()
      .insert(promptComparisons)
      .values({
        id,
        leftPromptVersionId: 'none',
        rightPromptVersionId: 'none',
        status: 'failed',
        summary,
        diffJson: JSON.stringify({ added: [], removed: [] }),
        createdAt: now,
      })
      .run();
    return { id, status: 'failed', summary, createdAt: now };
  }

  const right = versions[0];
  const left = versions[1] ?? versions[0];
  const diff = diffPromptText(left.instructions, right.instructions);
  const summary =
    left.id === right.id
      ? `Single prompt version available: ${right.id}.`
      : `Compared ${left.id} to ${right.id}: ${diff.added.length} added terms, ${diff.removed.length} removed terms.`;

  getDb()
    .insert(promptComparisons)
    .values({
      id,
      leftPromptVersionId: left.id,
      rightPromptVersionId: right.id,
      status: 'success',
      summary,
      diffJson: JSON.stringify(diff),
      createdAt: now,
    })
    .run();
  recordMetric('prompt.compare', 1, 'runs', { status: 'success' });

  return { id, status: 'success', summary, createdAt: now };
}

export function latestPromptComparisons(
  limit = DEFAULT_HISTORY_LIMIT,
): readonly PromptComparisonSummary[] {
  runMigrations();
  return getDb()
    .select({
      id: promptComparisons.id,
      status: promptComparisons.status,
      summary: promptComparisons.summary,
      createdAt: promptComparisons.createdAt,
    })
    .from(promptComparisons)
    .orderBy(desc(promptComparisons.createdAt))
    .limit(safeLimit(limit))
    .all();
}

export function briefHistory(limit = DEFAULT_HISTORY_LIMIT): readonly BriefHistoryEntry[] {
  runMigrations();
  return getDb()
    .select({
      runId: aiDailyBriefs.runId,
      generatedForDate: aiDailyBriefs.generatedForDate,
      title: aiDailyBriefs.title,
      summary: aiDailyBriefs.summary,
    })
    .from(aiDailyBriefs)
    .orderBy(desc(aiDailyBriefs.updatedAt))
    .limit(safeLimit(limit))
    .all();
}

function savedItemLines(limit: number): readonly string[] {
  return getDb()
    .select({
      title: items.title,
      url: items.url,
      sourceName: sources.name,
    })
    .from(ownerFeedback)
    .innerJoin(items, eq(ownerFeedback.itemId, items.id))
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(eq(ownerFeedback.action, SAVED_ACTION))
    .orderBy(desc(ownerFeedback.createdAt))
    .limit(limit)
    .all()
    .map((item) => `- [${item.title}](${item.url}) - ${item.sourceName}`);
}

function latestClusterLines(limit: number): readonly string[] {
  return getDb()
    .select({
      title: aiClusterSummaries.title,
      summary: aiClusterSummaries.summary,
      whyMatters: aiClusterSummaries.whyMatters,
    })
    .from(aiClusterSummaries)
    .orderBy(desc(aiClusterSummaries.updatedAt))
    .limit(limit)
    .all()
    .map(
      (cluster) => `- ${cluster.title}: ${cluster.summary} Why it matters: ${cluster.whyMatters}`,
    );
}

export function createContentDraftBundle(): ContentExportSummary {
  runMigrations();
  const now = new Date().toISOString();
  const title = `In The Know Draft Bundle ${now.slice(0, ISO_DATE_LENGTH)}`;
  const latestBrief = briefHistory(1)[0] ?? null;
  const body = [
    `# ${title}`,
    '',
    '## Daily Brief',
    latestBrief === null ? 'No daily brief has been generated yet.' : latestBrief.summary,
    '',
    '## Clusters',
    ...latestClusterLines(DEFAULT_EXPORT_LIMIT),
    '',
    '## Saved Reading Queue',
    ...savedItemLines(DEFAULT_EXPORT_LIMIT),
    '',
  ].join('\n');
  const id = crypto.randomUUID();

  getDb()
    .insert(contentExports)
    .values({
      id,
      kind: 'markdown_bundle',
      title,
      body,
      createdAt: now,
    })
    .run();
  recordMetric('content_export.created', 1, 'exports');

  return { id, kind: 'markdown_bundle', title, body, createdAt: now };
}

export function latestContentExports(
  limit = DEFAULT_HISTORY_LIMIT,
): readonly ContentExportSummary[] {
  runMigrations();
  return getDb()
    .select({
      id: contentExports.id,
      kind: contentExports.kind,
      title: contentExports.title,
      body: contentExports.body,
      createdAt: contentExports.createdAt,
    })
    .from(contentExports)
    .orderBy(desc(contentExports.createdAt))
    .limit(safeLimit(limit))
    .all();
}

export function getContentExport(exportId: string): ContentExportSummary | null {
  runMigrations();
  return (
    getDb()
      .select({
        id: contentExports.id,
        kind: contentExports.kind,
        title: contentExports.title,
        body: contentExports.body,
        createdAt: contentExports.createdAt,
      })
      .from(contentExports)
      .where(eq(contentExports.id, exportId))
      .get() ?? null
  );
}
