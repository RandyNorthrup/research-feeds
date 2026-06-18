import crypto from 'node:crypto';

import { desc, eq, gte, inArray } from 'drizzle-orm';
import type OpenAI from 'openai';
import type {
  Response as OpenAiResponse,
  ResponseCreateParamsNonStreaming,
} from 'openai/resources/responses/responses';
import { z } from 'zod';

import { getOpenAiClient } from '@/lib/ai/client';
import { getEnv } from '@/lib/config/env';
import { getAppSettings } from '@/lib/dashboard/preferences';
import { getDb } from '@/lib/db/client';
import {
  aiItemScores,
  aiRuns,
  aiUsageEvents,
  itemPillars,
  items,
  ownerFeedback,
  promptVersions,
  sources,
} from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';
import { PILLARS } from '@/lib/pillars/catalog';
import { seedSources } from '@/lib/sources/seed';

const PROMPT_VERSION = 'ai-pillar-classifier-v1';
const PROMPT_PURPOSE = 'pillar-classification';
const PROMPT_INSTRUCTIONS =
  'Classify source-backed feed items into the most accurate topic pillars and return ranking metadata without inventing unsupported facts.';
const OPENAI_PROVIDER = 'openai';
const GPT_54_MINI_INPUT_MICRO_USD_PER_MILLION_TOKENS = 750_000;
const GPT_54_MINI_OUTPUT_MICRO_USD_PER_MILLION_TOKENS = 4_500_000;
const TOKENS_PER_MILLION = 1_000_000;
const MAX_INPUT_EXCERPT_LENGTH = 700;
const SCORE_MIN = 0;
const SCORE_MAX = 100;
const ISO_DATE_LENGTH = 10;
const EMPTY_COUNT = 0;
const CANDIDATE_ROW_MULTIPLIER = 6;
const AI_PROVIDER_MAX_ATTEMPTS = 3;
const AI_PROVIDER_RETRY_BASE_MS = 1_000;
const RETRYABLE_STATUS_CODES = new Set([408, 409, 429, 500, 502, 503, 504]);
const VALID_PILLAR_SLUG_VALUES = PILLARS.map((pillar) => pillar.slug);
const VALID_PILLAR_SLUGS = new Set(VALID_PILLAR_SLUG_VALUES);
const OPENAI_KEY_NOT_READY_MESSAGE =
  'OpenAI API key must be configured and successfully tested first.';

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

const curatedItemSchema = z
  .object({
    item_id: z.string().min(1),
    relevance_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
    novelty_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
    quality_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
    final_score: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
    confidence: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
    pillar_slugs: z.array(z.string().min(1).refine(isValidPillarSlug)).min(1),
    why_shown: z.string().min(1),
  })
  .strict();

const curatedResponseSchema = z
  .object({
    items: z.array(curatedItemSchema),
  })
  .strict();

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
  required: ['items'],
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
        ],
        properties: {
          item_id: { type: 'string' },
          relevance_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          novelty_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          quality_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          final_score: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          confidence: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
          pillar_slugs: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', enum: VALID_PILLAR_SLUG_VALUES },
          },
          why_shown: { type: 'string' },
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

export function validateCuratedResponse(value: unknown): CuratedResponse {
  return curatedResponseSchema.parse(value);
}

function isValidPillarSlug(slug: string): boolean {
  return VALID_PILLAR_SLUGS.has(slug);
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
    available_pillars: PILLARS.map((pillar) => ({
      slug: pillar.slug,
      name: pillar.name,
      category: pillar.category,
      description: pillar.description,
    })),
    classification:
      'For every item, choose the most accurate available_pillars from the catalog. Treat deterministic_pillars as source hints only. Prefer specific pillars over broad categories. Use multiple pillars only when the item materially belongs in each one. Never return slugs outside available_pillars.',
    scoring:
      'Use 0-100 integer scores. final_score should combine pillar fit, source quality, recency, likely reading value, source diversity, and owner feedback signals.',
    constraints:
      'Do not invent facts beyond the provided fields. why_shown must explain the pillar assignment using only the title, source, URL, excerpt, and source hints.',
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
    db.delete(itemPillars).where(eq(itemPillars.itemId, item.item_id)).run();
    for (const pillarSlug of Array.from(new Set(item.pillar_slugs))) {
      db.insert(itemPillars)
        .values({
          itemId: item.item_id,
          pillarSlug,
          score: item.final_score,
        })
        .onConflictDoUpdate({
          target: [itemPillars.itemId, itemPillars.pillarSlug],
          set: { score: item.final_score },
        })
        .run();
    }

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
        riskFlagsJson: JSON.stringify([]),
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
          riskFlagsJson: JSON.stringify([]),
          pillarSlugsJson: JSON.stringify(item.pillar_slugs),
          updatedAt: now,
        },
      })
      .run();
  }

  return curatedItems.length;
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
  return persistCuratedItems(runId, validItems);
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
  const keyReady = getAppSettings().openAiApiKeyReady;

  if (!enabled || !keyReady || openai === null || candidates.length === 0) {
    insertRun(runId, model, candidates.length);
    const reason =
      dailyItemsRemaining === EMPTY_COUNT
        ? 'AI daily item limit reached.'
        : candidates.length === 0
          ? 'No candidate items available for AI curation.'
          : !keyReady || openai === null
            ? OPENAI_KEY_NOT_READY_MESSAGE
            : 'AI curation is disabled.';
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
            'You are a careful feed classifier. Return only schema-valid pillar classification data. Preserve item IDs and avoid unsupported claims.',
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
