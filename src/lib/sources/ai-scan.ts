import crypto from 'node:crypto';

import { and, desc, eq, gte, inArray } from 'drizzle-orm';
import type { ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses';
import { z } from 'zod';

import { getOpenAiClient } from '@/lib/ai/client';
import { getEnv } from '@/lib/config/env';
import { getAppSettings } from '@/lib/dashboard/preferences';
import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { sourceHealth, sourceScanRuns, sourceSuggestions, sources } from '@/lib/db/schema';
import { fetchFeedSource } from '@/lib/ingestion/feed-adapter';
import { recordMetric } from '@/lib/metrics/service';
import { PILLARS } from '@/lib/pillars/catalog';
import type { PillarSlug } from '@/lib/pillars/types';
import { discoverFeeds } from '@/lib/sources/discovery';
import { seedSources } from '@/lib/sources/seed';
import { validateOfficialSourceUrl } from '@/lib/sources/validation';

const PROMPT_VERSION = 'weekly-source-discovery-v1';
const OPENAI_KEY_NOT_READY_MESSAGE =
  'OpenAI API key must be configured and successfully tested first.';
const MIN_VALIDATED_FEED_ITEMS = 1;
const MAX_EXISTING_SOURCES_IN_PROMPT = 250;
const MAX_SOURCE_SCAN_TITLE_LENGTH = 120;
const MAX_SOURCE_SCAN_REASON_LENGTH = 320;
const MAX_SOURCE_SCAN_SOURCE_ID_LENGTH = 180;
const MAX_SOURCE_SCAN_CANDIDATES = 25;
const MAX_SOURCE_SCAN_REMOVALS = 10;
const MAX_EXISTING_FAILING_SOURCES_IN_PROMPT = 50;
const SOURCE_REMOVAL_FAILURE_THRESHOLD = 3;
const SCORE_MIN = 0;
const SCORE_MAX = 100;
const EMPTY_COUNT = 0;
const DEFAULT_PILLAR_SLUG: PillarSlug = 'software-engineering';

const sourceScanCandidateSchema = z
  .object({
    title: z.string().trim().min(1).max(MAX_SOURCE_SCAN_TITLE_LENGTH),
    homepage_url: z.string().url(),
    feed_url: z.string().url(),
    evidence_url: z.string().url(),
    pillar_slugs: z.array(z.string().min(1).refine(isValidPillarSlug)).min(1).max(3),
    reason: z.string().trim().min(1).max(MAX_SOURCE_SCAN_REASON_LENGTH),
    confidence: z.number().int().min(SCORE_MIN).max(SCORE_MAX),
  })
  .strict();

const sourceScanResponseSchema = z
  .object({
    candidates: z.array(sourceScanCandidateSchema).max(MAX_SOURCE_SCAN_CANDIDATES),
    source_removals: z
      .array(
        z
          .object({
            source_id: z.string().trim().min(1).max(MAX_SOURCE_SCAN_SOURCE_ID_LENGTH),
            reason: z.string().trim().min(1).max(MAX_SOURCE_SCAN_REASON_LENGTH),
          })
          .strict(),
      )
      .max(MAX_SOURCE_SCAN_REMOVALS),
  })
  .strict();

type SourceScanCandidate = z.infer<typeof sourceScanCandidateSchema>;
type SourceScanResponse = z.infer<typeof sourceScanResponseSchema>;

type SourceScanRunStatus = 'running' | 'success' | 'failed' | 'skipped';

export type SourceScanSummary = {
  runId: string;
  status: Exclude<SourceScanRunStatus, 'running'>;
  model: string;
  reasoningEffort: string;
  candidatesFound: number;
  suggestionsCreated: number;
  sourcesRemoved: number;
  errorMessage: string | null;
};

type ResolvedCandidate = {
  candidate: SourceScanCandidate;
  feedUrl: string;
  itemCount: number;
};

type FailingSourceForPrompt = {
  id: string;
  name: string;
  url: string;
  kind: string;
  ownerManaged: boolean;
  consecutiveFailures: number;
  lastFetchedAt: string | null;
  lastError: string | null;
};

type SourceRemovalRequest = SourceScanResponse['source_removals'][number];

function isValidPillarSlug(slug: string): boolean {
  return PILLARS.some((pillar) => pillar.slug === slug);
}

function validPillarSlugs(slugs: readonly string[]): readonly PillarSlug[] {
  const unique = Array.from(new Set(slugs));
  const filtered = unique.filter((slug): slug is PillarSlug => isValidPillarSlug(slug));
  return filtered.length > EMPTY_COUNT ? filtered : [DEFAULT_PILLAR_SLUG];
}

function boundedScore(value: number): number {
  return Math.min(SCORE_MAX, Math.max(SCORE_MIN, value));
}

export function validateSourceScanResponse(value: unknown): SourceScanResponse {
  return sourceScanResponseSchema.parse(value);
}

function existingSourcesForPrompt(): readonly { name: string; url: string }[] {
  return getDb()
    .select({
      name: sources.name,
      url: sources.url,
    })
    .from(sources)
    .limit(MAX_EXISTING_SOURCES_IN_PROMPT)
    .all();
}

function failingSourcesForPrompt(): readonly FailingSourceForPrompt[] {
  return getDb()
    .select({
      id: sources.id,
      name: sources.name,
      url: sources.url,
      kind: sources.kind,
      ownerManaged: sources.isUserManaged,
      consecutiveFailures: sourceHealth.consecutiveFailures,
      lastFetchedAt: sourceHealth.lastFetchedAt,
      lastError: sourceHealth.lastError,
    })
    .from(sources)
    .innerJoin(sourceHealth, eq(sources.id, sourceHealth.sourceId))
    .where(
      and(
        eq(sources.isEnabled, true),
        eq(sourceHealth.lastStatus, 'failed'),
        gte(sourceHealth.consecutiveFailures, SOURCE_REMOVAL_FAILURE_THRESHOLD),
      ),
    )
    .orderBy(desc(sourceHealth.consecutiveFailures), desc(sourceHealth.lastFetchedAt))
    .limit(MAX_EXISTING_FAILING_SOURCES_IN_PROMPT)
    .all();
}

function buildSourceScanPrompt(maxCandidates: number): string {
  return JSON.stringify({
    task: 'Find high-signal official scholarly APIs, journal feeds, preprint feeds, and professional publication sources that should be suggested for this research dashboard.',
    prompt_version: PROMPT_VERSION,
    max_candidates: maxCandidates,
    available_areas_of_interest: PILLARS.map((pillar) => ({
      slug: pillar.slug,
      name: pillar.name,
      category: pillar.category,
      description: pillar.description,
    })),
    existing_sources: existingSourcesForPrompt(),
    failing_sources: failingSourcesForPrompt(),
    requirements: [
      'Prefer official APIs and metadata indexes when they expose stable literature records: PubMed, Europe PMC, Crossref, OpenAlex, DataCite, arXiv, bioRxiv, medRxiv, ClinicalTrials.gov, IEEE Xplore, and equivalent official services.',
      'Use RSS or Atom only for official journal, society, agency report, or preprint table-of-contents feeds when a better API is not available.',
      'Return only source URLs owned by the publisher, repository, society, government body, or official scholarly index.',
      'Do not force coverage. If a candidate is weak, stale, duplicate, unofficial, or probably not a source endpoint, omit it.',
      'Avoid Reddit, generic social firehoses, consumer news, magazines, personal blogs, content farms, scraped mirrors, newsletters with no official endpoint, and private or paywalled-only feeds.',
      'Map each source to one to three precise research disciplines. Prefer specific disciplines over broad catchalls.',
      'Use evidence_url for the page proving the official source endpoint or publisher relevance. Do not invent URLs.',
    ],
    removal_policy: [
      'Assess only the provided failing_sources for removal. Never invent source IDs.',
      `Each failing source already has at least ${SOURCE_REMOVAL_FAILURE_THRESHOLD} consecutive local fetch failures. Still return a source_removals entry only when the source appears repeatedly unavailable, rate-limited, dead, duplicated, or no longer worth keeping.`,
      `Return at most ${MAX_SOURCE_SCAN_REMOVALS} source_removals entries. Return an empty array when uncertain.`,
      'Do not remove sources just to make room for new suggestions.',
    ],
    output_contract: {
      candidates:
        'Array of title, homepage_url, feed_url, evidence_url, pillar_slugs, reason, confidence. Return an empty array when nothing clears the bar.',
      source_removals:
        'Array of source_id and reason for failing_sources that should be removed or paused. Return an empty array when none clear the bar.',
    },
  });
}

function responseInput(maxCandidates: number): ResponseCreateParamsNonStreaming {
  return {
    model: getEnv().SOURCE_SCAN_MODEL,
    reasoning: { effort: getEnv().SOURCE_SCAN_REASONING_EFFORT },
    tools: [{ type: 'web_search', search_context_size: 'high' }],
    include: ['web_search_call.action.sources'],
    input: [
      {
        role: 'system',
        content:
          'You are a conservative scholarly-source discovery analyst. Suggest only real official APIs or publication feeds likely to stay useful. Return strict JSON only.',
      },
      {
        role: 'user',
        content: buildSourceScanPrompt(maxCandidates),
      },
    ],
    text: {
      format: {
        type: 'json_schema',
        name: 'source_scan_candidates',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['candidates', 'source_removals'],
          properties: {
            candidates: {
              type: 'array',
              maxItems: MAX_SOURCE_SCAN_CANDIDATES,
              items: {
                type: 'object',
                additionalProperties: false,
                required: [
                  'title',
                  'homepage_url',
                  'feed_url',
                  'evidence_url',
                  'pillar_slugs',
                  'reason',
                  'confidence',
                ],
                properties: {
                  title: { type: 'string' },
                  homepage_url: { type: 'string' },
                  feed_url: { type: 'string' },
                  evidence_url: { type: 'string' },
                  pillar_slugs: {
                    type: 'array',
                    minItems: 1,
                    maxItems: 3,
                    items: { type: 'string', enum: PILLARS.map((pillar) => pillar.slug) },
                  },
                  reason: { type: 'string' },
                  confidence: { type: 'integer', minimum: SCORE_MIN, maximum: SCORE_MAX },
                },
              },
            },
            source_removals: {
              type: 'array',
              maxItems: MAX_SOURCE_SCAN_REMOVALS,
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['source_id', 'reason'],
                properties: {
                  source_id: { type: 'string' },
                  reason: { type: 'string' },
                },
              },
            },
          },
        },
      },
    },
  };
}

function insertSourceScanRun(
  runId: string,
  model: string,
  reasoningEffort: string,
  startedAt: string,
): void {
  getDb()
    .insert(sourceScanRuns)
    .values({
      id: runId,
      startedAt,
      finishedAt: null,
      status: 'running',
      model,
      reasoningEffort,
      candidatesFound: EMPTY_COUNT,
      suggestionsCreated: EMPTY_COUNT,
      sourcesRemoved: EMPTY_COUNT,
      errorMessage: null,
    })
    .run();
}

function finishSourceScanRun(
  runId: string,
  status: SourceScanSummary['status'],
  candidatesFound: number,
  suggestionsCreated: number,
  sourcesRemoved: number,
  errorMessage: string | null,
): void {
  getDb()
    .update(sourceScanRuns)
    .set({
      finishedAt: new Date().toISOString(),
      status,
      candidatesFound,
      suggestionsCreated,
      sourcesRemoved,
      errorMessage,
    })
    .where(eq(sourceScanRuns.id, runId))
    .run();
}

function sourceExists(feedUrl: string): boolean {
  const source = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, feedUrl))
    .get();
  if (source !== undefined) {
    return true;
  }

  const suggestion = getDb()
    .select({ id: sourceSuggestions.id })
    .from(sourceSuggestions)
    .where(eq(sourceSuggestions.sourceUrl, feedUrl))
    .get();
  return suggestion !== undefined;
}

async function validateCandidateFeed(candidate: SourceScanCandidate): Promise<ResolvedCandidate> {
  const candidateUrls = new Map<string, string>();
  candidateUrls.set(
    validateOfficialSourceUrl(candidate.feed_url).toString(),
    'AI-provided feed URL',
  );

  try {
    const discovered = await discoverFeeds(candidate.homepage_url);
    for (const feed of discovered) {
      candidateUrls.set(feed.url, `discovered from ${candidate.homepage_url}`);
    }
  } catch {
    // Direct feed validation can still succeed. Discovery is a fallback, not a hard gate.
  }

  let lastError = 'No official research source candidate could be validated.';
  for (const [feedUrl, source] of candidateUrls.entries()) {
    try {
      const items = await fetchFeedSource({
        id: crypto.randomUUID(),
        name: candidate.title,
        url: feedUrl,
        kind: 'rss',
        pillarSlugs: validPillarSlugs(candidate.pillar_slugs),
      });
      if (items.length >= MIN_VALIDATED_FEED_ITEMS) {
        return { candidate, feedUrl, itemCount: items.length };
      }

      lastError = `${source} returned no feed items.`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : `${source} failed validation.`;
    }
  }

  throw new Error(lastError);
}

export async function createSourceScanSuggestionsFromCandidates(
  runId: string,
  candidates: readonly SourceScanCandidate[],
): Promise<number> {
  seedSources();
  const now = new Date().toISOString();
  const createdSuggestionIds: string[] = [];

  for (const candidate of candidates) {
    try {
      const resolved = await validateCandidateFeed(candidate);
      if (sourceExists(resolved.feedUrl)) {
        continue;
      }

      const suggestionId = crypto.randomUUID();
      getDb()
        .insert(sourceSuggestions)
        .values({
          id: suggestionId,
          sourceUrl: resolved.feedUrl,
          title: candidate.title,
          homepageUrl: candidate.homepage_url,
          pillarSlugsJson: JSON.stringify(validPillarSlugs(candidate.pillar_slugs)),
          score: boundedScore(candidate.confidence),
          reason: `${candidate.reason} Validated ${resolved.itemCount} recent feed items.`,
          status: 'pending',
          scanRunId: runId,
          evidenceUrl: candidate.evidence_url,
          validationStatus: 'success',
          validationError: null,
          verifiedAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .run();
      createdSuggestionIds.push(suggestionId);
    } catch {
      continue;
    }
  }

  return createdSuggestionIds.length;
}

function uniqueRemovalRequests(
  removals: readonly SourceRemovalRequest[],
): readonly SourceRemovalRequest[] {
  const seenSourceIds = new Set<string>();
  const unique: SourceRemovalRequest[] = [];
  for (const removal of removals) {
    if (seenSourceIds.has(removal.source_id)) {
      continue;
    }

    seenSourceIds.add(removal.source_id);
    unique.push(removal);
    if (unique.length >= MAX_SOURCE_SCAN_REMOVALS) {
      break;
    }
  }

  return unique;
}

export function applySourceScanRemovals(removals: readonly SourceRemovalRequest[]): number {
  runMigrations();
  const removalRequests = uniqueRemovalRequests(removals);
  if (removalRequests.length === EMPTY_COUNT) {
    return EMPTY_COUNT;
  }

  const eligibleSources = new Map(
    failingSourcesForPrompt().map((source) => [
      source.id,
      {
        isUserManaged: source.ownerManaged,
      },
    ]),
  );
  const now = new Date().toISOString();
  let removed = EMPTY_COUNT;

  for (const removal of removalRequests) {
    const source = eligibleSources.get(removal.source_id);
    if (source === undefined) {
      continue;
    }

    const result = source.isUserManaged
      ? getDb().delete(sources).where(eq(sources.id, removal.source_id)).run()
      : getDb()
          .update(sources)
          .set({ isEnabled: false, cooldownUntil: null, updatedAt: now })
          .where(eq(sources.id, removal.source_id))
          .run();

    if (result.changes > EMPTY_COUNT) {
      removed += 1;
    }
  }

  return removed;
}

export async function runWeeklySourceScan(): Promise<SourceScanSummary> {
  runMigrations();
  seedSources();
  const env = getEnv();
  const runId = crypto.randomUUID();
  const model = env.SOURCE_SCAN_MODEL;
  const reasoningEffort = env.SOURCE_SCAN_REASONING_EFFORT;
  const startedAt = new Date().toISOString();
  const openai = getOpenAiClient();
  const keyReady = getAppSettings().openAiApiKeyReady;

  insertSourceScanRun(runId, model, reasoningEffort, startedAt);

  if (!keyReady || openai === null) {
    finishSourceScanRun(
      runId,
      'skipped',
      EMPTY_COUNT,
      EMPTY_COUNT,
      EMPTY_COUNT,
      OPENAI_KEY_NOT_READY_MESSAGE,
    );
    recordMetric('sources.scan_skipped', 1, 'runs', { reason: OPENAI_KEY_NOT_READY_MESSAGE });
    return {
      runId,
      status: 'skipped',
      model,
      reasoningEffort,
      candidatesFound: EMPTY_COUNT,
      suggestionsCreated: EMPTY_COUNT,
      sourcesRemoved: EMPTY_COUNT,
      errorMessage: OPENAI_KEY_NOT_READY_MESSAGE,
    };
  }

  try {
    const response = await openai.responses.create(responseInput(env.SOURCE_SCAN_MAX_CANDIDATES));
    const parsed = validateSourceScanResponse(JSON.parse(response.output_text));
    const candidates = parsed.candidates.slice(0, env.SOURCE_SCAN_MAX_CANDIDATES);
    const suggestionsCreated = await createSourceScanSuggestionsFromCandidates(runId, candidates);
    const sourcesRemoved = applySourceScanRemovals(parsed.source_removals);
    finishSourceScanRun(
      runId,
      'success',
      candidates.length,
      suggestionsCreated,
      sourcesRemoved,
      null,
    );
    recordMetric('sources.scan_candidates_found', candidates.length, 'sources', { model });
    recordMetric('sources.scan_suggestions_created', suggestionsCreated, 'sources', { model });
    recordMetric('sources.scan_sources_removed', sourcesRemoved, 'sources', { model });

    return {
      runId,
      status: 'success',
      model,
      reasoningEffort,
      candidatesFound: candidates.length,
      suggestionsCreated,
      sourcesRemoved,
      errorMessage: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown source scan error';
    finishSourceScanRun(runId, 'failed', EMPTY_COUNT, EMPTY_COUNT, EMPTY_COUNT, message);
    recordMetric('sources.scan_failed', 1, 'runs', { model });

    return {
      runId,
      status: 'failed',
      model,
      reasoningEffort,
      candidatesFound: EMPTY_COUNT,
      suggestionsCreated: EMPTY_COUNT,
      sourcesRemoved: EMPTY_COUNT,
      errorMessage: message,
    };
  }
}

export function latestSourceScanRuns(limit = 5): readonly SourceScanSummary[] {
  runMigrations();
  return getDb()
    .select({
      runId: sourceScanRuns.id,
      status: sourceScanRuns.status,
      model: sourceScanRuns.model,
      reasoningEffort: sourceScanRuns.reasoningEffort,
      candidatesFound: sourceScanRuns.candidatesFound,
      suggestionsCreated: sourceScanRuns.suggestionsCreated,
      sourcesRemoved: sourceScanRuns.sourcesRemoved,
      errorMessage: sourceScanRuns.errorMessage,
    })
    .from(sourceScanRuns)
    .where(inArray(sourceScanRuns.status, ['success', 'failed', 'skipped']))
    .orderBy(desc(sourceScanRuns.startedAt))
    .limit(limit)
    .all()
    .map((run) => ({
      ...run,
      status: run.status as SourceScanSummary['status'],
    }));
}
