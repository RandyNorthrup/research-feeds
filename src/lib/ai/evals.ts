import crypto from 'node:crypto';

import { desc, eq } from 'drizzle-orm';

import { validateCuratedResponseForEval } from '@/lib/ai/curation';
import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiEvalCases, aiEvalRuns } from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';

const FIXTURE_CASE_ID = 'schema-ranking-core-v1';
const INITIAL_COUNT = 0;
const MIN_EXPECTED_FINAL_SCORE = 80;

type EvalExpected = {
  requiredItemIds: readonly string[];
  minFinalScore: number;
  minClusters: number;
};

type EvalFixture = {
  response: unknown;
};

export type AiEvalSummary = {
  runId: string;
  status: 'success' | 'failed';
  casesRun: number;
  casesPassed: number;
  errorMessage: string | null;
};

const DEFAULT_CASE = {
  id: FIXTURE_CASE_ID,
  name: 'Schema-valid ranking fixture',
  fixture: {
    response: {
      items: [
        {
          item_id: 'item-ai-safety',
          relevance_score: 92,
          novelty_score: 84,
          quality_score: 88,
          final_score: 90,
          confidence: 87,
          pillar_slugs: ['artificial-intelligence', 'cybersecurity'],
          why_shown: 'Strong fit for AI and security pillars with clear operational relevance.',
          summary: 'A source-backed summary of a concrete AI safety/security development.',
          key_points: ['Relevant to AI operations', 'Clear security angle'],
          risk_flags: ['excerpt_limited'],
          content_ideas: ['Draft a short checklist from the cited source.'],
        },
      ],
      clusters: [
        {
          title: 'AI safety operations',
          summary: 'Related AI security and operational safety signals.',
          why_matters: 'This affects practical AI system deployment decisions.',
          item_ids: ['item-ai-safety'],
          pillar_slugs: ['artificial-intelligence', 'cybersecurity'],
          content_ideas: ['Turn the story into a private research note.'],
        },
      ],
      daily_brief: {
        title: 'AI safety brief',
        summary: 'A concise private brief grounded in the fixture item.',
        highlights: ['AI safety and cybersecurity overlap is prominent.'],
        next_actions: ['Review the original source before writing.'],
        content_ideas: ['Create a source-linked outline.'],
      },
    },
  } satisfies EvalFixture,
  expected: {
    requiredItemIds: ['item-ai-safety'],
    minFinalScore: MIN_EXPECTED_FINAL_SCORE,
    minClusters: 1,
  } satisfies EvalExpected,
} as const;

function ensureDefaultCases(): void {
  const now = new Date().toISOString();
  getDb()
    .insert(aiEvalCases)
    .values({
      id: DEFAULT_CASE.id,
      name: DEFAULT_CASE.name,
      fixtureJson: JSON.stringify(DEFAULT_CASE.fixture),
      expectedJson: JSON.stringify(DEFAULT_CASE.expected),
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
}

function evaluateCase(fixture: EvalFixture, expected: EvalExpected): boolean {
  const parsed = validateCuratedResponseForEval(fixture.response);
  const scoredIds = new Set(parsed.items.map((item) => item.item_id));
  const hasRequiredItems = expected.requiredItemIds.every((itemId) => scoredIds.has(itemId));
  const highEnoughScores = parsed.items.every((item) => item.final_score >= expected.minFinalScore);
  return hasRequiredItems && highEnoughScores && parsed.clusters.length >= expected.minClusters;
}

function parseCaseJson<T>(value: string): T {
  return JSON.parse(value) as T;
}

export function runAiEvalSuite(): AiEvalSummary {
  runMigrations();
  ensureDefaultCases();
  const runId = crypto.randomUUID();
  const startedAt = new Date().toISOString();

  try {
    const cases = getDb()
      .select({
        fixtureJson: aiEvalCases.fixtureJson,
        expectedJson: aiEvalCases.expectedJson,
      })
      .from(aiEvalCases)
      .where(eq(aiEvalCases.isEnabled, true))
      .all();
    const casesPassed = cases.filter((evalCase) =>
      evaluateCase(
        parseCaseJson<EvalFixture>(evalCase.fixtureJson),
        parseCaseJson<EvalExpected>(evalCase.expectedJson),
      ),
    ).length;
    const status = casesPassed === cases.length ? 'success' : 'failed';
    const errorMessage =
      status === 'success' ? null : `${cases.length - casesPassed} AI eval cases failed.`;

    getDb()
      .insert(aiEvalRuns)
      .values({
        id: runId,
        status,
        startedAt,
        finishedAt: new Date().toISOString(),
        casesRun: cases.length,
        casesPassed,
        errorMessage,
      })
      .run();
    recordMetric('ai.eval_cases_passed', casesPassed, 'cases', { status });

    return {
      runId,
      status,
      casesRun: cases.length,
      casesPassed,
      errorMessage,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown AI eval error';
    getDb()
      .insert(aiEvalRuns)
      .values({
        id: runId,
        status: 'failed',
        startedAt,
        finishedAt: new Date().toISOString(),
        casesRun: INITIAL_COUNT,
        casesPassed: INITIAL_COUNT,
        errorMessage: message,
      })
      .run();
    recordMetric('ai.eval_cases_passed', INITIAL_COUNT, 'cases', { status: 'failed' });

    return {
      runId,
      status: 'failed',
      casesRun: INITIAL_COUNT,
      casesPassed: INITIAL_COUNT,
      errorMessage: message,
    };
  }
}

export function latestAiEvalRuns(limit = 5) {
  runMigrations();
  return getDb()
    .select({
      id: aiEvalRuns.id,
      status: aiEvalRuns.status,
      finishedAt: aiEvalRuns.finishedAt,
      casesRun: aiEvalRuns.casesRun,
      casesPassed: aiEvalRuns.casesPassed,
      errorMessage: aiEvalRuns.errorMessage,
    })
    .from(aiEvalRuns)
    .orderBy(desc(aiEvalRuns.startedAt))
    .limit(limit)
    .all();
}
