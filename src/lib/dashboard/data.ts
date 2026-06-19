import { desc, eq, inArray, ne, sql } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import {
  aiArticleSummaries,
  aiItemScores,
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

export const FEED_PAGE_SIZE_OPTIONS = [10, 20, 50, 100, 500, 1_000] as const;

const DEFAULT_FEED_PAGE_SIZE = 20;
const MIN_FEED_PAGE = 1;
const MAX_SEARCH_KEYWORDS = 12;
const MAX_SEARCH_KEYWORD_LENGTH = 48;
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
  whyShown: string | null;
  confidence: number | null;
  isSaved: boolean;
  articleSummary: {
    tldr: string;
    generatedAt: string;
  } | null;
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
  articleSummary: {
    tldr: string;
    generatedAt: string;
  } | null;
};

export type FeedFilters = {
  page: number;
  pageSize: number;
  searchKeywords: readonly string[];
};

export type FeedPagination = {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startItem: number;
  endItem: number;
  hasPreviousPage: boolean;
  hasNextPage: boolean;
};

export type DashboardData = {
  items: readonly DashboardItem[];
  feedFilters: FeedFilters;
  feedPagination: FeedPagination;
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
  savedPagination: FeedPagination;
  savedTotalItems: number;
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
  feedFilters?: Partial<FeedFilters>;
};

type RawQueryValue = string | readonly string[] | undefined;

function firstRawString(raw: RawQueryValue): string | null {
  if (typeof raw === 'string') {
    return raw;
  }

  if (Array.isArray(raw)) {
    return raw.find((value) => value.length > 0) ?? null;
  }

  return null;
}

export function normalizeFeedPageSize(raw: RawQueryValue | number): number {
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(firstRawString(raw) ?? '', 10);

  return FEED_PAGE_SIZE_OPTIONS.find((option) => option === parsed) ?? DEFAULT_FEED_PAGE_SIZE;
}

export function normalizeFeedPage(raw: RawQueryValue | number): number {
  const parsed = typeof raw === 'number' ? raw : Number.parseInt(firstRawString(raw) ?? '', 10);

  return Number.isSafeInteger(parsed) && parsed >= MIN_FEED_PAGE ? parsed : MIN_FEED_PAGE;
}

export function normalizeSearchKeywords(...rawValues: readonly RawQueryValue[]): readonly string[] {
  const keywords: string[] = [];
  const seen = new Set<string>();

  for (const rawValue of rawValues) {
    const values =
      typeof rawValue === 'string' ? [rawValue] : Array.isArray(rawValue) ? rawValue : [];

    for (const value of values) {
      for (const piece of value.split(',')) {
        const keyword = piece
          .trim()
          .replace(/\s+/g, ' ')
          .slice(0, MAX_SEARCH_KEYWORD_LENGTH)
          .toLowerCase();
        if (keyword.length === 0 || seen.has(keyword)) {
          continue;
        }

        seen.add(keyword);
        keywords.push(keyword);
        if (keywords.length >= MAX_SEARCH_KEYWORDS) {
          return keywords;
        }
      }
    }
  }

  return keywords;
}

function normalizeFeedFilters(filters: DashboardOptions['feedFilters']): FeedFilters {
  return {
    page: normalizeFeedPage(filters?.page),
    pageSize: normalizeFeedPageSize(filters?.pageSize),
    searchKeywords: normalizeSearchKeywords(filters?.searchKeywords),
  };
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

type SearchableDashboardItem = {
  title: string;
  excerpt: string;
  sourceName: string;
  pillarSlugs: readonly string[];
};

function matchesSearchKeywords(
  item: SearchableDashboardItem,
  searchKeywords: readonly string[],
): boolean {
  if (searchKeywords.length === 0) {
    return true;
  }

  const haystack =
    `${item.title} ${item.excerpt} ${item.sourceName} ${item.pillarSlugs.join(' ')}`.toLowerCase();
  return searchKeywords.every((keyword) => haystack.includes(keyword));
}

function sortedFeedItems(
  itemMap: ReadonlyMap<string, DashboardItem>,
  includeAiFeatures: boolean,
): DashboardItem[] {
  return Array.from(itemMap.values()).sort((left, right) => {
    const leftScore = includeAiFeatures
      ? (left.aiScore ?? left.deterministicScore)
      : left.deterministicScore;
    const rightScore = includeAiFeatures
      ? (right.aiScore ?? right.deterministicScore)
      : right.deterministicScore;
    if (rightScore !== leftScore) {
      return rightScore - leftScore;
    }

    const leftPublished = left.publishedAt === null ? 0 : new Date(left.publishedAt).getTime();
    const rightPublished = right.publishedAt === null ? 0 : new Date(right.publishedAt).getTime();
    if (rightPublished !== leftPublished) {
      return rightPublished - leftPublished;
    }

    return left.id.localeCompare(right.id);
  });
}

function paginateItems<T>(
  allItems: readonly T[],
  filters: FeedFilters,
): { items: readonly T[]; pagination: FeedPagination } {
  const totalItems = allItems.length;
  const totalPages = Math.max(MIN_FEED_PAGE, Math.ceil(totalItems / filters.pageSize));
  const page = Math.min(filters.page, totalPages);
  const startIndex = (page - MIN_FEED_PAGE) * filters.pageSize;
  const pageItems = allItems.slice(startIndex, startIndex + filters.pageSize);
  const startItem = totalItems === EMPTY_COUNT ? EMPTY_COUNT : startIndex + 1;
  const endItem = startIndex + pageItems.length;

  return {
    items: pageItems,
    pagination: {
      page,
      pageSize: filters.pageSize,
      totalItems,
      totalPages,
      startItem,
      endItem,
      hasPreviousPage: page > MIN_FEED_PAGE,
      hasNextPage: page < totalPages,
    },
  };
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

function latestAiRunRow(includeSkipped: boolean) {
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
      .where(includeSkipped ? undefined : ne(aiRuns.status, 'skipped'))
      .orderBy(desc(aiRuns.startedAt))
      .limit(1)
      .get() ?? null
  );
}

function latestAiRun() {
  return latestAiRunRow(false) ?? latestAiRunRow(true);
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
      articleSummaryTldr: aiArticleSummaries.tldr,
      articleSummaryGeneratedAt: aiArticleSummaries.generatedAt,
    })
    .from(ownerFeedback)
    .innerJoin(items, eq(ownerFeedback.itemId, items.id))
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .leftJoin(itemPillars, eq(items.id, itemPillars.itemId))
    .leftJoin(aiArticleSummaries, eq(items.id, aiArticleSummaries.itemId))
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
        articleSummary:
          row.articleSummaryTldr === null || row.articleSummaryGeneratedAt === null
            ? null
            : {
                tldr: row.articleSummaryTldr,
                generatedAt: row.articleSummaryGeneratedAt,
              },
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

function filterSavedItems(
  allItems: readonly SavedDashboardItem[],
  selectedPillars: readonly string[],
  filters: FeedFilters,
): readonly SavedDashboardItem[] {
  if (selectedPillars.length === EMPTY_COUNT) {
    return [];
  }

  const selectedPillarSet = new Set(selectedPillars);
  return allItems
    .filter((item) => item.pillarSlugs.some((pillarSlug) => selectedPillarSet.has(pillarSlug)))
    .filter((item) => matchesSearchKeywords(item, filters.searchKeywords));
}

export function getDashboardData(
  pillarSlugs?: readonly string[],
  options: DashboardOptions = {},
): DashboardData {
  seedSources();
  const db = getDb();
  const includeAiFeatures = options.includeAiFeatures ?? true;
  const feedFilters = normalizeFeedFilters(options.feedFilters);
  const feedbackByItem = feedbackSummaries();
  const activeFavoritePillars = getActiveFavoritePillars();
  const selectedPillars =
    pillarSlugs !== undefined
      ? pillarSlugs
      : (activeFavoritePillars ?? PILLARS.slice(0, 8).map((pillar) => pillar.slug));
  const muteTerms = enabledMuteTerms();

  const itemRows =
    selectedPillars.length === 0
      ? []
      : db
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
            articleSummaryTldr: aiArticleSummaries.tldr,
            articleSummaryGeneratedAt: aiArticleSummaries.generatedAt,
          })
          .from(items)
          .innerJoin(sources, eq(items.sourceId, sources.id))
          .innerJoin(itemPillars, eq(items.id, itemPillars.itemId))
          .leftJoin(aiItemScores, eq(items.id, aiItemScores.itemId))
          .leftJoin(aiArticleSummaries, eq(items.id, aiArticleSummaries.itemId))
          .where(inArray(itemPillars.pillarSlug, selectedPillars))
          .orderBy(
            includeAiFeatures
              ? desc(sql`COALESCE(${aiItemScores.finalScore}, ${itemPillars.score})`)
              : desc(itemPillars.score),
          )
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
        whyShown: includeAiFeatures ? row.whyShown : null,
        confidence: includeAiFeatures ? row.confidence : null,
        isSaved: feedback?.isSaved ?? false,
        articleSummary:
          row.articleSummaryTldr === null || row.articleSummaryGeneratedAt === null
            ? null
            : {
                tldr: row.articleSummaryTldr,
                generatedAt: row.articleSummaryGeneratedAt,
              },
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
  const aiRun = latestAiRun();
  const filteredItems = sortedFeedItems(byId, includeAiFeatures).filter((item) =>
    matchesSearchKeywords(item, feedFilters.searchKeywords),
  );
  const paginatedFeed = paginateItems(filteredItems, feedFilters);
  const allSavedItems = savedItems(feedbackByItem);
  const paginatedSaved = paginateItems(
    filterSavedItems(allSavedItems, selectedPillars, feedFilters),
    feedFilters,
  );

  return {
    items: paginatedFeed.items,
    feedFilters,
    feedPagination: paginatedFeed.pagination,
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
    savedItems: paginatedSaved.items,
    savedPagination: paginatedSaved.pagination,
    savedTotalItems: allSavedItems.length,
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
