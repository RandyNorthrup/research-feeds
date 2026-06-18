import crypto from 'node:crypto';

import { desc, eq, gte, inArray } from 'drizzle-orm';
import OpenAI from 'openai';
import type {
  Response as OpenAiResponse,
  ResponseCreateParamsNonStreaming,
} from 'openai/resources/responses/responses';
import { z } from 'zod';

import { getEnv } from '@/lib/config/env';
import { getDb } from '@/lib/db/client';
import {
  aiClusterSummaries,
  aiDailyBriefs,
  aiItemScores,
  aiItemSummaries,
  aiRuns,
  aiUsageEvents,
  itemPillars,
  items,
  ownerFeedback,
  promptVersions,
  sources,
} from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';
import { seedSources } from '@/lib/sources/seed';

const PROMPT_VERSION = 'ai-curation-v2';
const PROMPT_PURPOSE = 'personal-feed-curation';
const PROMPT_INSTRUCTIONS =
  'Rank source-backed feed items, summarize high-signal takeaways, cluster related stories, produce a private daily brief, and suggest source-grounded content ideas without inventing unsupported facts.';
const OPENAI_PROVIDER = 'openai';
const GPT_54_MINI_INPUT_MICRO_USD_PER_MILLION_TOKENS = 750_000;
const GPT_54_MINI_OUTPUT_MICRO_USD_PER_MILLION_TOKENS = 4_500_000;
const TOKENS_PER_MILLION = 1_000_000;
const MAX_INPUT_EXCERPT_LENGTH = 700;
const SCORE_MIN = 0;
const SCORE_MAX = 100;
const MIN_KEY_POINTS = 1;
const MAX_KEY_POINTS = 4;
const MAX_RISK_FLAGS = 4;
const MAX_CONTENT_IDEAS = 4;
const ISO_DATE_LENGTH = 10;
const MIN_CLUSTERS = 1;
const MAX_CLUSTERS = 5;
const MIN_CLUSTER_ITEMS = 1;
const MAX_CLUSTER_ITEMS = 5;
const MIN_BRIEF_HIGHLIGHTS = 1;
const MAX_BRIEF_HIGHLIGHTS = 6;
const MAX_BRIEF_ACTIONS = 5;
const EMPTY_COUNT = 0;
const CANDIDATE_ROW_MULTIPLIER = 6;
const AI_PROVIDER_MAX_ATTEMPTS = 3;
const AI_PROVIDER_RETRY_BASE_MS = 1_000;
const RETRYABLE_STATUS_CODES = new Set([408, 409, 429, 500, 502, 503, 504]);

type PricingSnapshot = {
  source: string;
  model: string;
  inputMicroUsdPerMillionTokens: number;
  outputMicroUsdPerMillionTokens: number;
};

const PRICING_BY_MODEL: Readonly<Record<string, Omit<PricingSnapshot, 'model'>>> = {
  'gpt-5.4-mini': {
    source: 'OpenAI pricing page verified 2026-06-18',
    inputMicroUsdPerMillionTokens: GPT_54_MINI_INPUT_MICRO_USD_PER_MILLION_TOKENS,
    outputMicroUsdPerMillionTokens: GPT_54_MINI_OUTPUT_MICRO_USD_PER_MILLION_TOKENS,
  },
};

const curatedItemSchema = z.object({
  item_id: z.string().min(1),
  relevance_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  novelty_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  quality_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  final_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  confidence: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  pillar_slugs: z.array(z.string().min(1)).min(1),
  why_shown: z.string().min(1),
  summary: z.string().min(1),
  key_points: z.array(z.string().min(1)).min(MIN_KEY_POINTS).max(MAX_KEY_POINTS),
  risk_flags: z.array(z.string().min(1)).max(MAX_RISK_FLAGS),
  content_ideas: z.array(z.string().min(1)).max(MAX_CONTENT_IDEAS),
});

const curatedClusterSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  why_matters: z.string().min(1),
  item_ids: z.array(z.string().min(1)).min(MIN_CLUSTER_ITEMS).max(MAX_CLUSTER_ITEMS),
  pillar_slugs: z.array(z.string().min(1)).min(1),
  content_ideas: z.array(z.string().min(1)).max(MAX_CONTENT_IDEAS),
});

const dailyBriefSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  highlights: z.array(z.string().min(1)).min(MIN_BRIEF_HIGHLIGHTS).max(MAX_BRIEF_HIGHLIGHTS),
  next_actions: z.array(z.string().min(1)).max(MAX_BRIEF_ACTIONS),
  content_ideas: z.array(z.string().min(1)).max(MAX_CONTENT_IDEAS),
});

const curatedResponseSchema = z.object({
  items: z.array(curatedItemSchema),
  clusters: z.array(curatedClusterSchema).min(MIN_CLUSTERS).max(MAX_CLUSTERS),
  daily_brief: dailyBriefSchema,
});

const usageSchema = z
  .object({
    input_tokens: z.number().int().nonnegative().optional(),
    output_tokens: z.number().int().nonnegative().optional(),
    total_tokens: z.number().int().nonnegative().optional(),
  })
  .passthrough();

const curatedResponseJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['items', 'clusters', 'daily_brief'],
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'item_id',
          'relevance_score',
          'novelty_score',
          'quality_score',
          'final_score',
          'confidence',
          'pillar_slugs',
          'why_shown',
          'summary',
          'key_points',
          'risk_flags',
          'content_ideas',
        ],
        properties: {
          item_id: { type: 'string' },
          relevance_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          novelty_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          quality_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          final_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          confidence: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          pillar_slugs: { type: 'array', minItems: 1, items: { type: 'string' } },
          why_shown: { type: 'string' },
          summary: { type: 'string' },
          key_points: {
            type: 'array',
            minItems: MIN_KEY_POINTS,
            maxItems: MAX_KEY_POINTS,
            items: { type: 'string' },
          },
          risk_flags: {
            type: 'array',
            maxItems: MAX_RISK_FLAGS,
            items: { type: 'string' },
          },
          content_ideas: {
            type: 'array',
            maxItems: MAX_CONTENT_IDEAS,
            items: { type: 'string' },
          },
        },
      },
    },
    clusters: {
      type: 'array',
      minItems: MIN_CLUSTERS,
      maxItems: MAX_CLUSTERS,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'summary', 'why_matters', 'item_ids', 'pillar_slugs', 'content_ideas'],
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          why_matters: { type: 'string' },
          item_ids: {
            type: 'array',
            minItems: MIN_CLUSTER_ITEMS,
            maxItems: MAX_CLUSTER_ITEMS,
            items: { type: 'string' },
          },
          pillar_slugs: { type: 'array', minItems: 1, items: { type: 'string' } },
          content_ideas: {
            type: 'array',
            maxItems: MAX_CONTENT_IDEAS,
            items: { type: 'string' },
          },
        },
      },
    },
    daily_brief: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'summary', 'highlights', 'next_actions', 'content_ideas'],
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        highlights: {
          type: 'array',
          minItems: MIN_BRIEF_HIGHLIGHTS,
          maxItems: MAX_BRIEF_HIGHLIGHTS,
          items: { type: 'string' },
        },
        next_actions: {
          type: 'array',
          maxItems: MAX_BRIEF_ACTIONS,
          items: { type: 'string' },
        },
        content_ideas: {
          type: 'array',
          maxItems: MAX_CONTENT_IDEAS,
          items: { type: 'string' },
        },
      },
    },
  },
} as const;

type CandidateItem = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  publishedAt: string | null;
  pillarSlugs: readonly string[];
  feedbackSignals: readonly string[];
};

type CuratedResponse = z.infer<typeof curatedResponseSchema>;

export type AiCurationSummary = {
  runId: string;
  status: 'success' | 'failed' | 'skipped';
  model: string;
  itemsAttempted: number;
  itemsScored: number;
  errorMessage: string | null;
};

export function validateCuratedResponseForEval(value: unknown): CuratedResponse {
  return curatedResponseSchema.parse(value);
}

let client: OpenAI | undefined;

function getOpenAiClient(): OpenAI | null {
  const env = getEnv();
  if (env.OPENAI_API_KEY === undefined) {
    return null;
  }

  client ??= new OpenAI({
    apiKey: env.OPENAI_API_KEY,
    timeout: env.AI_REQUEST_TIMEOUT_MS,
  });

  return client;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function statusFromError(error: unknown): number | null {
  if (error !== null && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === 'number' ? status : null;
  }

  return null;
}

function shouldRetryProviderError(error: unknown): boolean {
  const status = statusFromError(error);
  if (status === null) {
    return false;
  }

  return RETRYABLE_STATUS_CODES.has(status) || status >= 500;
}

async function createResponseWithRetry(
  openai: OpenAI,
  input: ResponseCreateParamsNonStreaming,
): Promise<OpenAiResponse> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= AI_PROVIDER_MAX_ATTEMPTS; attempt += 1) {
    try {
      return await openai.responses.create(input);
    } catch (error) {
      lastError = error;
      if (attempt === AI_PROVIDER_MAX_ATTEMPTS || !shouldRetryProviderError(error)) {
        throw error;
      }

      await sleep(AI_PROVIDER_RETRY_BASE_MS * attempt);
    }
  }

  throw lastError;
}

function feedbackSignalsFor(itemIds: readonly string[]): Map<string, string[]> {
  const signals = new Map<string, string[]>();
  if (itemIds.length === 0) {
    return signals;
  }

  const rows = getDb()
    .select({
      itemId: ownerFeedback.itemId,
      action: ownerFeedback.action,
    })
    .from(ownerFeedback)
    .where(inArray(ownerFeedback.itemId, itemIds))
    .all();

  for (const row of rows) {
    const existing = signals.get(row.itemId) ?? [];
    signals.set(row.itemId, [...existing, row.action]);
  }

  return signals;
}

function itemsScoredSince(startedAt: string): number {
  return getDb()
    .select({ itemsScored: aiRuns.itemsScored })
    .from(aiRuns)
    .where(gte(aiRuns.startedAt, startedAt))
    .all()
    .reduce((total, row) => total + row.itemsScored, EMPTY_COUNT);
}

function getCandidateItems(limit: number): readonly CandidateItem[] {
  seedSources();
  const rows = getDb()
    .select({
      id: items.id,
      title: items.title,
      url: items.url,
      sourceName: sources.name,
      excerpt: items.excerpt,
      publishedAt: items.publishedAt,
      pillarSlug: itemPillars.pillarSlug,
    })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .innerJoin(itemPillars, eq(items.id, itemPillars.itemId))
    .orderBy(desc(items.publishedAt))
    .limit(limit * CANDIDATE_ROW_MULTIPLIER)
    .all();

  const byId = new Map<string, Omit<CandidateItem, 'feedbackSignals'>>();
  for (const row of rows) {
    const existing = byId.get(row.id);
    if (existing === undefined) {
      byId.set(row.id, {
        id: row.id,
        title: row.title,
        url: row.url,
        sourceName: row.sourceName,
        excerpt: row.excerpt.slice(0, MAX_INPUT_EXCERPT_LENGTH),
        publishedAt: row.publishedAt,
        pillarSlugs: [row.pillarSlug],
      });
      continue;
    }

    byId.set(row.id, {
      ...existing,
      pillarSlugs: [...existing.pillarSlugs, row.pillarSlug],
    });
  }

  const feedback = feedbackSignalsFor(Array.from(byId.keys()));
  return Array.from(byId.values())
    .map((item) => ({
      ...item,
      feedbackSignals: feedback.get(item.id) ?? [],
    }))
    .filter((item) => !item.feedbackSignals.includes('hide'))
    .slice(0, limit);
}

function buildPrompt(candidates: readonly CandidateItem[]): string {
  return JSON.stringify({
    task: PROMPT_INSTRUCTIONS,
    current_date: new Date().toISOString().slice(0, ISO_DATE_LENGTH),
    scoring:
      'Use 0-100 integer scores. final_score should combine relevance, novelty, quality, likely reading value, source diversity, and owner feedback signals.',
    clustering:
      'Create 1-5 clusters of related items when themes overlap. Clusters must reference only provided item_id values.',
    briefing:
      'Write a concise daily brief from the provided items. Include highlights, useful next actions, and private content ideas that are grounded in the source items.',
    constraints:
      'Do not invent facts beyond the provided fields. Mention uncertainty with risk_flags when the excerpt is thin, promotional, old, or source quality is unclear.',
    items: candidates.map((item) => ({
      item_id: item.id,
      title: item.title,
      source: item.sourceName,
      url: item.url,
      excerpt: item.excerpt,
      published_at: item.publishedAt,
      deterministic_pillars: item.pillarSlugs,
      owner_feedback: item.feedbackSignals,
    })),
  });
}

function ensurePromptVersion(now: string): void {
  getDb()
    .insert(promptVersions)
    .values({
      id: PROMPT_VERSION,
      purpose: PROMPT_PURPOSE,
      instructions: PROMPT_INSTRUCTIONS,
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
}

function insertRun(runId: string, model: string, itemsAttempted: number): void {
  const now = new Date().toISOString();
  ensurePromptVersion(now);
  getDb()
    .insert(aiRuns)
    .values({
      id: runId,
      startedAt: now,
      finishedAt: null,
      status: 'running',
      model,
      promptVersion: PROMPT_VERSION,
      itemsAttempted,
      itemsScored: EMPTY_COUNT,
      errorMessage: null,
    })
    .run();
}

function finishRun(
  runId: string,
  status: AiCurationSummary['status'],
  itemsScored: number,
  errorMessage: string | null,
): void {
  getDb()
    .update(aiRuns)
    .set({
      finishedAt: new Date().toISOString(),
      status,
      itemsScored,
      errorMessage,
    })
    .where(eq(aiRuns.id, runId))
    .run();
}

function persistCuratedItems(
  runId: string,
  curatedItems: readonly z.infer<typeof curatedItemSchema>[],
): number {
  const db = getDb();
  const now = new Date().toISOString();

  for (const item of curatedItems) {
    db.insert(aiItemScores)
      .values({
        itemId: item.item_id,
        runId,
        relevanceScore: item.relevance_score,
        noveltyScore: item.novelty_score,
        qualityScore: item.quality_score,
        finalScore: item.final_score,
        confidence: item.confidence,
        whyShown: item.why_shown,
        riskFlagsJson: JSON.stringify(item.risk_flags),
        pillarSlugsJson: JSON.stringify(item.pillar_slugs),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: aiItemScores.itemId,
        set: {
          runId,
          relevanceScore: item.relevance_score,
          noveltyScore: item.novelty_score,
          qualityScore: item.quality_score,
          finalScore: item.final_score,
          confidence: item.confidence,
          whyShown: item.why_shown,
          riskFlagsJson: JSON.stringify(item.risk_flags),
          pillarSlugsJson: JSON.stringify(item.pillar_slugs),
          updatedAt: now,
        },
      })
      .run();

    db.insert(aiItemSummaries)
      .values({
        itemId: item.item_id,
        runId,
        summary: item.summary,
        keyPointsJson: JSON.stringify(item.key_points),
        contentIdeasJson: JSON.stringify(item.content_ideas),
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: aiItemSummaries.itemId,
        set: {
          runId,
          summary: item.summary,
          keyPointsJson: JSON.stringify(item.key_points),
          contentIdeasJson: JSON.stringify(item.content_ideas),
          updatedAt: now,
        },
      })
      .run();
  }

  return curatedItems.length;
}

function persistClusters(
  runId: string,
  candidateIds: ReadonlySet<string>,
  clusters: readonly z.infer<typeof curatedClusterSchema>[],
): number {
  const db = getDb();
  const now = new Date().toISOString();
  let inserted = EMPTY_COUNT;

  for (const cluster of clusters) {
    const itemIds = cluster.item_ids.filter((itemId) => candidateIds.has(itemId));
    if (itemIds.length === 0) {
      continue;
    }

    db.insert(aiClusterSummaries)
      .values({
        id: crypto.randomUUID(),
        runId,
        title: cluster.title,
        summary: cluster.summary,
        whyMatters: cluster.why_matters,
        itemIdsJson: JSON.stringify(itemIds),
        pillarSlugsJson: JSON.stringify(cluster.pillar_slugs),
        contentIdeasJson: JSON.stringify(cluster.content_ideas),
        updatedAt: now,
      })
      .run();
    inserted += 1;
  }

  return inserted;
}

function persistDailyBrief(runId: string, dailyBrief: z.infer<typeof dailyBriefSchema>): void {
  const now = new Date().toISOString();
  const generatedForDate = now.slice(0, ISO_DATE_LENGTH);
  getDb()
    .insert(aiDailyBriefs)
    .values({
      runId,
      generatedForDate,
      title: dailyBrief.title,
      summary: dailyBrief.summary,
      highlightsJson: JSON.stringify(dailyBrief.highlights),
      nextActionsJson: JSON.stringify(dailyBrief.next_actions),
      contentIdeasJson: JSON.stringify(dailyBrief.content_ideas),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: aiDailyBriefs.runId,
      set: {
        generatedForDate,
        title: dailyBrief.title,
        summary: dailyBrief.summary,
        highlightsJson: JSON.stringify(dailyBrief.highlights),
        nextActionsJson: JSON.stringify(dailyBrief.next_actions),
        contentIdeasJson: JSON.stringify(dailyBrief.content_ideas),
        updatedAt: now,
      },
    })
    .run();
}

function persistUsage(runId: string, model: string, usage: unknown): void {
  const parsed = usageSchema.safeParse(usage);
  if (!parsed.success) {
    return;
  }

  const inputTokens = parsed.data.input_tokens ?? EMPTY_COUNT;
  const outputTokens = parsed.data.output_tokens ?? EMPTY_COUNT;
  const totalTokens = parsed.data.total_tokens ?? inputTokens + outputTokens;
  const pricing = PRICING_BY_MODEL[model] ?? {
    source: 'No verified local pricing snapshot for this model.',
    inputMicroUsdPerMillionTokens: EMPTY_COUNT,
    outputMicroUsdPerMillionTokens: EMPTY_COUNT,
  };
  const pricingSnapshot: PricingSnapshot = {
    source: pricing.source,
    model,
    inputMicroUsdPerMillionTokens: pricing.inputMicroUsdPerMillionTokens,
    outputMicroUsdPerMillionTokens: pricing.outputMicroUsdPerMillionTokens,
  };
  const estimatedCostMicroUsd = Math.round(
    (inputTokens * pricing.inputMicroUsdPerMillionTokens +
      outputTokens * pricing.outputMicroUsdPerMillionTokens) /
      TOKENS_PER_MILLION,
  );

  getDb()
    .insert(aiUsageEvents)
    .values({
      id: crypto.randomUUID(),
      runId,
      provider: OPENAI_PROVIDER,
      model,
      inputTokens,
      outputTokens,
      totalTokens,
      estimatedCostMicroUsd,
      pricingSnapshotJson: JSON.stringify(pricingSnapshot),
      createdAt: new Date().toISOString(),
    })
    .run();
  recordMetric('ai.usage_tokens', totalTokens, 'tokens', { model });
  recordMetric('ai.estimated_cost_micro_usd', estimatedCostMicroUsd, 'micro_usd', { model });
}

function persistCuratedResponse(
  runId: string,
  candidateIds: ReadonlySet<string>,
  curatedResponse: CuratedResponse,
): number {
  const validItems = curatedResponse.items.filter((item) => candidateIds.has(item.item_id));
  const itemsScored = persistCuratedItems(runId, validItems);
  persistClusters(runId, candidateIds, curatedResponse.clusters);
  persistDailyBrief(runId, curatedResponse.daily_brief);
  return itemsScored;
}

export async function runAiCuration(options: { force?: boolean } = {}): Promise<AiCurationSummary> {
  const env = getEnv();
  const runId = crypto.randomUUID();
  const model = env.OPENAI_MODEL;
  seedSources();
  const todayStart = new Date().toISOString().slice(0, ISO_DATE_LENGTH);
  const dailyItemsRemaining = Math.max(
    EMPTY_COUNT,
    env.AI_DAILY_ITEM_LIMIT - itemsScoredSince(todayStart),
  );
  const candidateLimit = Math.min(env.AI_MAX_ITEMS_PER_RUN, dailyItemsRemaining);
  const candidates = candidateLimit === EMPTY_COUNT ? [] : getCandidateItems(candidateLimit);
  const openai = getOpenAiClient();
  const enabled = env.AI_CURATION_ENABLED || options.force === true;

  if (!enabled || openai === null || candidates.length === 0) {
    insertRun(runId, model, candidates.length);
    const reason =
      dailyItemsRemaining === EMPTY_COUNT
        ? 'AI daily item limit reached.'
        : candidates.length === 0
          ? 'No candidate items available for AI curation.'
          : 'AI curation is disabled or no OpenAI API key is configured.';
    finishRun(runId, 'skipped', EMPTY_COUNT, reason);
    recordMetric('ai.curation_skipped', 1, 'runs', { reason });
    return {
      runId,
      status: 'skipped',
      model,
      itemsAttempted: candidates.length,
      itemsScored: EMPTY_COUNT,
      errorMessage: reason,
    };
  }

  insertRun(runId, model, candidates.length);

  try {
    const response = await createResponseWithRetry(openai, {
      model,
      input: [
        {
          role: 'system',
          content:
            'You are a careful personal research editor. Return only schema-valid curation data. Preserve source URLs and avoid unsupported claims.',
        },
        {
          role: 'user',
          content: buildPrompt(candidates),
        },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'curated_feed_items',
          strict: true,
          schema: curatedResponseJsonSchema,
        },
      },
    });
    const parsed = curatedResponseSchema.parse(JSON.parse(response.output_text));
    const candidateIds = new Set(candidates.map((item) => item.id));
    const itemsScored = persistCuratedResponse(runId, candidateIds, parsed);
    persistUsage(runId, model, response.usage);

    finishRun(runId, 'success', itemsScored, null);
    recordMetric('ai.items_scored', itemsScored, 'items', { model, status: 'success' });

    return {
      runId,
      status: 'success',
      model,
      itemsAttempted: candidates.length,
      itemsScored,
      errorMessage: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI curation error';
    finishRun(runId, 'failed', EMPTY_COUNT, message);
    recordMetric('ai.items_scored', EMPTY_COUNT, 'items', { model, status: 'failed' });

    return {
      runId,
      status: 'failed',
      model,
      itemsAttempted: candidates.length,
      itemsScored: EMPTY_COUNT,
      errorMessage: message,
    };
  }
}
