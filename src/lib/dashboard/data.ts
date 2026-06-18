import { desc, eq, inArray, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import {
  aiClusterSummaries,
  aiDailyBriefs,
  aiItemScores,
  aiItemSummaries,
  aiRuns,
  aiUsageEvents,
  ingestionRuns,
  itemPillars,
  items,
  ownerFeedback,
  sourceHealth,
  sourcePillars,
  sources,
} from '@/lib/db/schema';
import { PILLARS } from '@/lib/pillars/catalog';
import { seedSources } from '@/lib/sources/seed';

import { enabledMuteTerms, getActiveFavoritePillars } from './preferences';

const DEFAULT_ITEM_LIMIT = 40;
const QUERY_ROW_MULTIPLIER = 4;
const DEFAULT_RECENCY_SCORE = 10;
const HIDDEN_ACTION = 'hide';
const SAVED_ACTION = 'save';
const MORE_LIKE_THIS_ACTION = 'more_like_this';
const LESS_LIKE_THIS_ACTION = 'less_like_this';
const SAVED_SCORE_BOOST = 15;
const MORE_LIKE_THIS_SCORE_BOOST = 8;
const LESS_LIKE_THIS_SCORE_PENALTY = 10;
const EMPTY_COUNT = 0;

type FeedbackSummary = {
  isSaved: boolean;
  isHidden: boolean;
  moreLikeThisCount: number;
  lessLikeThisCount: number;
};

type DashboardItem = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  publishedAt: string | null;
  pillarSlugs: readonly string[];
  deterministicScore: number;
  aiScore: number | null;
  aiSummary: string | null;
  keyPoints: readonly string[];
  contentIdeas: readonly string[];
  whyShown: string | null;
  confidence: number | null;
  riskFlags: readonly string[];
  isSaved: boolean;
};

type SavedDashboardItem = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  publishedAt: string | null;
  pillarSlugs: readonly string[];
  savedAt: string;
};

export type DashboardData = {
  items: readonly DashboardItem[];
  clusters: readonly {
    title: string;
    summary: string;
    whyMatters: string;
    itemIds: readonly string[];
    pillarSlugs: readonly string[];
    contentIdeas: readonly string[];
  }[];
  dailyBrief: {
    generatedForDate: string;
    title: string;
    summary: string;
    highlights: readonly string[];
    nextActions: readonly string[];
    contentIdeas: readonly string[];
  } | null;
  latestAiRun: {
    status: string;
    model: string;
    finishedAt: string | null;
    itemsScored: number;
    totalTokens: number | null;
    estimatedCostMicroUsd: number | null;
    errorMessage: string | null;
  } | null;
  savedItems: readonly SavedDashboardItem[];
  sourceCount: number;
  healthySourceCount: number;
  latestRun: {
    status: string;
    finishedAt: string | null;
    itemsFound: number;
    itemsInserted: number;
  } | null;
};

type DashboardOptions = {
  includeAiFeatures?: boolean;
};

function parseJsonArray(value: string | null): readonly string[] {
  if (value === null) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === 'string')
      : [];
  } catch {
    return [];
  }
}

function recencyScore(publishedAt: string | null): number {
  if (publishedAt === null) {
    return 0;
  }

  const ageHours = (Date.now() - new Date(publishedAt).getTime()) / (60 * 60 * 1_000);
  if (!Number.isFinite(ageHours) || ageHours < 0) {
    return DEFAULT_RECENCY_SCORE;
  }

  return Math.max(0, DEFAULT_RECENCY_SCORE - Math.floor(ageHours / 24));
}

function feedbackSummaries(): Map<string, FeedbackSummary> {
  const summaries = new Map<string, FeedbackSummary>();
  const rows = getDb()
    .select({ itemId: ownerFeedback.itemId, action: ownerFeedback.action })
    .from(ownerFeedback)
    .all();

  for (const row of rows) {
    const existing = summaries.get(row.itemId) ?? {
      isSaved: false,
      isHidden: false,
      moreLikeThisCount: EMPTY_COUNT,
      lessLikeThisCount: EMPTY_COUNT,
    };

    summaries.set(row.itemId, {
      isSaved: existing.isSaved || row.action === SAVED_ACTION,
      isHidden: existing.isHidden || row.action === HIDDEN_ACTION,
      moreLikeThisCount:
        existing.moreLikeThisCount + (row.action === MORE_LIKE_THIS_ACTION ? 1 : 0),
      lessLikeThisCount:
        existing.lessLikeThisCount + (row.action === LESS_LIKE_THIS_ACTION ? 1 : 0),
    });
  }

  return summaries;
}

function feedbackScore(summary: FeedbackSummary | undefined): number {
  if (summary === undefined) {
    return 0;
  }

  const savedBoost = summary.isSaved ? SAVED_SCORE_BOOST : 0;
  const moreBoost = summary.moreLikeThisCount * MORE_LIKE_THIS_SCORE_BOOST;
  const lessPenalty = summary.lessLikeThisCount * LESS_LIKE_THIS_SCORE_PENALTY;
  return savedBoost + moreBoost - lessPenalty;
}

function mutedByTerms(
  row: { title: string; excerpt: string; sourceName: string },
  terms: readonly string[],
): boolean {
  if (terms.length === 0) {
    return false;
  }

  const haystack = `${row.title} ${row.excerpt} ${row.sourceName}`.toLowerCase();
  return terms.some((term) => haystack.includes(term));
}

function latestIngestionRun() {
  return (
    getDb()
      .select({
        status: ingestionRuns.status,
        finishedAt: ingestionRuns.finishedAt,
        itemsFound: ingestionRuns.itemsFound,
        itemsInserted: ingestionRuns.itemsInserted,
      })
      .from(ingestionRuns)
      .orderBy(desc(ingestionRuns.startedAt))
      .limit(1)
      .get() ?? null
  );
}

function latestAiRun() {
  return (
    getDb()
      .select({
        id: aiRuns.id,
        status: aiRuns.status,
        model: aiRuns.model,
        finishedAt: aiRuns.finishedAt,
        itemsScored: aiRuns.itemsScored,
        errorMessage: aiRuns.errorMessage,
        totalTokens: aiUsageEvents.totalTokens,
        estimatedCostMicroUsd: aiUsageEvents.estimatedCostMicroUsd,
      })
      .from(aiRuns)
      .leftJoin(aiUsageEvents, eq(aiRuns.id, aiUsageEvents.runId))
      .orderBy(desc(aiRuns.startedAt))
      .limit(1)
      .get() ?? null
  );
}

function savedItems(
  feedbackByItem: ReadonlyMap<string, FeedbackSummary>,
): readonly SavedDashboardItem[] {
  const rows = getDb()
    .select({
      id: items.id,
      title: items.title,
      url: items.url,
      sourceName: sources.name,
      excerpt: items.excerpt,
      publishedAt: items.publishedAt,
      pillarSlug: itemPillars.pillarSlug,
      savedAt: ownerFeedback.createdAt,
    })
    .from(ownerFeedback)
    .innerJoin(items, eq(ownerFeedback.itemId, items.id))
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .leftJoin(itemPillars, eq(items.id, itemPillars.itemId))
    .where(eq(ownerFeedback.action, SAVED_ACTION))
    .orderBy(desc(ownerFeedback.createdAt))
    .all();
  const byId = new Map<string, SavedDashboardItem>();

  for (const row of rows) {
    const feedback = feedbackByItem.get(row.id);
    if (feedback?.isSaved !== true || feedback.isHidden) {
      continue;
    }

    const existing = byId.get(row.id);
    if (existing === undefined) {
      byId.set(row.id, {
        id: row.id,
        title: row.title,
        url: row.url,
        sourceName: row.sourceName,
        excerpt: row.excerpt,
        publishedAt: row.publishedAt,
        pillarSlugs: row.pillarSlug === null ? [] : [row.pillarSlug],
        savedAt: row.savedAt,
      });
      continue;
    }

    if (row.pillarSlug !== null && !existing.pillarSlugs.includes(row.pillarSlug)) {
      byId.set(row.id, {
        ...existing,
        pillarSlugs: [...existing.pillarSlugs, row.pillarSlug],
      });
    }
  }

  return Array.from(byId.values());
}

function latestSuccessfulAiRunId(): string | null {
  return (
    getDb()
      .select({ id: aiRuns.id })
      .from(aiRuns)
      .where(eq(aiRuns.status, 'success'))
      .orderBy(desc(aiRuns.startedAt))
      .limit(1)
      .get()?.id ?? null
  );
}

function aiClusters(runId: string | null): DashboardData['clusters'] {
  if (runId === null) {
    return [];
  }

  return getDb()
    .select({
      title: aiClusterSummaries.title,
      summary: aiClusterSummaries.summary,
      whyMatters: aiClusterSummaries.whyMatters,
      itemIdsJson: aiClusterSummaries.itemIdsJson,
      pillarSlugsJson: aiClusterSummaries.pillarSlugsJson,
      contentIdeasJson: aiClusterSummaries.contentIdeasJson,
    })
    .from(aiClusterSummaries)
    .where(eq(aiClusterSummaries.runId, runId))
    .all()
    .map((row) => ({
      title: row.title,
      summary: row.summary,
      whyMatters: row.whyMatters,
      itemIds: parseJsonArray(row.itemIdsJson),
      pillarSlugs: parseJsonArray(row.pillarSlugsJson),
      contentIdeas: parseJsonArray(row.contentIdeasJson),
    }));
}

function dailyBrief(runId: string | null): DashboardData['dailyBrief'] {
  if (runId === null) {
    return null;
  }

  const row =
    getDb()
      .select({
        generatedForDate: aiDailyBriefs.generatedForDate,
        title: aiDailyBriefs.title,
        summary: aiDailyBriefs.summary,
        highlightsJson: aiDailyBriefs.highlightsJson,
        nextActionsJson: aiDailyBriefs.nextActionsJson,
        contentIdeasJson: aiDailyBriefs.contentIdeasJson,
      })
      .from(aiDailyBriefs)
      .where(eq(aiDailyBriefs.runId, runId))
      .limit(1)
      .get() ?? null;

  if (row === null) {
    return null;
  }

  return {
    generatedForDate: row.generatedForDate,
    title: row.title,
    summary: row.summary,
    highlights: parseJsonArray(row.highlightsJson),
    nextActions: parseJsonArray(row.nextActionsJson),
    contentIdeas: parseJsonArray(row.contentIdeasJson),
  };
}

export function getDashboardData(
  pillarSlugs: readonly string[] = [],
  options: DashboardOptions = {},
): DashboardData {
  seedSources();
  const db = getDb();
  const includeAiFeatures = options.includeAiFeatures ?? true;
  const feedbackByItem = feedbackSummaries();
  const activeFavoritePillars = getActiveFavoritePillars();
  const selectedPillars =
    pillarSlugs.length > 0
      ? pillarSlugs
      : (activeFavoritePillars ?? PILLARS.slice(0, 8).map((pillar) => pillar.slug));
  const muteTerms = enabledMuteTerms();

  const itemRows = db
    .select({
      id: items.id,
      title: items.title,
      url: items.url,
      sourceName: sources.name,
      excerpt: items.excerpt,
      publishedAt: items.publishedAt,
      pillarSlug: itemPillars.pillarSlug,
      pillarScore: itemPillars.score,
      aiScore: aiItemScores.finalScore,
      whyShown: aiItemScores.whyShown,
      confidence: aiItemScores.confidence,
      riskFlagsJson: aiItemScores.riskFlagsJson,
      aiSummary: aiItemSummaries.summary,
      keyPointsJson: aiItemSummaries.keyPointsJson,
      contentIdeasJson: aiItemSummaries.contentIdeasJson,
    })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .innerJoin(itemPillars, eq(items.id, itemPillars.itemId))
    .leftJoin(aiItemScores, eq(items.id, aiItemScores.itemId))
    .leftJoin(aiItemSummaries, eq(items.id, aiItemSummaries.itemId))
    .where(inArray(itemPillars.pillarSlug, selectedPillars))
    .orderBy(
      includeAiFeatures
        ? desc(sql`COALESCE(${aiItemScores.finalScore}, ${itemPillars.score})`)
        : desc(itemPillars.score),
    )
    .limit(DEFAULT_ITEM_LIMIT * QUERY_ROW_MULTIPLIER)
    .all()
    .filter((row) => {
      const feedback = feedbackByItem.get(row.id);
      return feedback?.isHidden !== true && feedback?.isSaved !== true;
    })
    .filter((row) => !mutedByTerms(row, muteTerms));

  const byId = new Map<string, DashboardItem>();
  for (const row of itemRows) {
    const existing = byId.get(row.id);
    const feedback = feedbackByItem.get(row.id);
    const deterministicScore =
      row.pillarScore + recencyScore(row.publishedAt) + feedbackScore(feedback);

    if (existing === undefined) {
      byId.set(row.id, {
        id: row.id,
        title: row.title,
        url: row.url,
        sourceName: row.sourceName,
        excerpt: row.excerpt,
        publishedAt: row.publishedAt,
        pillarSlugs: [row.pillarSlug],
        deterministicScore,
        aiScore: includeAiFeatures ? row.aiScore : null,
        aiSummary: includeAiFeatures ? row.aiSummary : null,
        keyPoints: includeAiFeatures ? parseJsonArray(row.keyPointsJson) : [],
        contentIdeas: includeAiFeatures ? parseJsonArray(row.contentIdeasJson) : [],
        whyShown: includeAiFeatures ? row.whyShown : null,
        confidence: includeAiFeatures ? row.confidence : null,
        riskFlags: includeAiFeatures ? parseJsonArray(row.riskFlagsJson) : [],
        isSaved: feedback?.isSaved ?? false,
      });
      continue;
    }

    byId.set(row.id, {
      ...existing,
      pillarSlugs: [...existing.pillarSlugs, row.pillarSlug],
      deterministicScore: Math.max(existing.deterministicScore, deterministicScore),
    });
  }

  const sourceCount = db.select({ id: sources.id }).from(sources).all().length;
  const healthySourceCount = db
    .select({ sourceId: sourceHealth.sourceId })
    .from(sourceHealth)
    .where(eq(sourceHealth.lastStatus, 'success'))
    .all().length;
  const aiRun = includeAiFeatures ? latestAiRun() : null;
  const successfulAiRunId = includeAiFeatures ? latestSuccessfulAiRunId() : null;

  return {
    items: Array.from(byId.values())
      .sort((left, right) => {
        const leftScore = includeAiFeatures
          ? (left.aiScore ?? left.deterministicScore)
          : left.deterministicScore;
        const rightScore = includeAiFeatures
          ? (right.aiScore ?? right.deterministicScore)
          : right.deterministicScore;
        return rightScore - leftScore;
      })
      .slice(0, DEFAULT_ITEM_LIMIT),
    clusters: aiClusters(successfulAiRunId),
    dailyBrief: dailyBrief(successfulAiRunId),
    latestAiRun:
      aiRun === null
        ? null
        : {
            status: aiRun.status,
            model: aiRun.model,
            finishedAt: aiRun.finishedAt,
            itemsScored: aiRun.itemsScored,
            totalTokens: aiRun.totalTokens,
            estimatedCostMicroUsd: aiRun.estimatedCostMicroUsd,
            errorMessage: aiRun.errorMessage,
          },
    savedItems: savedItems(feedbackByItem),
    sourceCount,
    healthySourceCount,
    latestRun: latestIngestionRun(),
  };
}

export function getSourceCatalog() {
  seedSources();
  return getDb()
    .select({
      id: sources.id,
      name: sources.name,
      url: sources.url,
      homepageUrl: sources.homepageUrl,
      kind: sources.kind,
      description: sources.description,
      isEnabled: sources.isEnabled,
      isUserManaged: sources.isUserManaged,
      cooldownUntil: sources.cooldownUntil,
      lastTestedAt: sources.lastTestedAt,
      lastTestStatus: sources.lastTestStatus,
      lastTestError: sources.lastTestError,
      lastStatus: sourceHealth.lastStatus,
      lastError: sourceHealth.lastError,
      lastFetchedAt: sourceHealth.lastFetchedAt,
      consecutiveFailures: sourceHealth.consecutiveFailures,
      itemsSeen: sourceHealth.itemsSeen,
      pillarSlug: sourcePillars.pillarSlug,
    })
    .from(sources)
    .leftJoin(sourceHealth, eq(sources.id, sourceHealth.sourceId))
    .leftJoin(sourcePillars, eq(sources.id, sourcePillars.sourceId))
    .all();
}
