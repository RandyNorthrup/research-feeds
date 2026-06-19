import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetEnvForTests } from '@/lib/config/env';
import { closeDbForTests, getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { sourceHealth, sourceSuggestions, sources } from '@/lib/db/schema';
import {
  applySourceScanRemovals,
  createSourceScanSuggestionsFromCandidates,
} from '@/lib/sources/ai-scan';

const lookupMock = vi.hoisted(() => vi.fn());

vi.mock('node:dns/promises', () => ({
  lookup: lookupMock,
}));

const FEED_XML = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>Example Engineering</title>
    <item>
      <title>Durable source scanning</title>
      <link>https://example.org/articles/source-scanning</link>
      <description>Feed validation fixture.</description>
      <pubDate>Fri, 19 Jun 2026 00:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const REPEATED_FAILURES = 3;
const LOW_FAILURES = 2;
const INITIAL_ITEMS_SEEN = 0;
const PUBLIC_TEST_RECORDS = [{ address: '93.184.216.34', family: 4 }];
let tempDir: string;

function insertFailingSource({
  consecutiveFailures,
  isUserManaged,
  sourceId,
}: {
  consecutiveFailures: number;
  isUserManaged: boolean;
  sourceId: string;
}): void {
  runMigrations();
  const now = new Date().toISOString();
  getDb()
    .insert(sources)
    .values({
      id: sourceId,
      name: sourceId,
      url: `https://example.org/${sourceId}.xml`,
      homepageUrl: 'https://example.org',
      kind: 'rss',
      description: 'Source removal test fixture.',
      isEnabled: true,
      isUserManaged,
      cooldownUntil: null,
      lastTestedAt: null,
      lastTestStatus: 'never',
      lastTestError: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  getDb()
    .insert(sourceHealth)
    .values({
      sourceId,
      lastFetchedAt: now,
      lastSuccessAt: null,
      lastStatus: 'failed',
      lastError: 'HTTP 429 Too Many Requests',
      consecutiveFailures,
      itemsSeen: INITIAL_ITEMS_SEEN,
    })
    .run();
}

describe('weekly source scan suggestions', () => {
  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'research-feeds-source-scan-'));
    lookupMock.mockReset();
    lookupMock.mockResolvedValue(PUBLIC_TEST_RECORDS);
    vi.stubEnv('DATABASE_PATH', path.join(tempDir, 'test.db'));
    resetEnvForTests();
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response(FEED_XML, { headers: { 'content-type': 'application/rss+xml' } }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    closeDbForTests();
    resetEnvForTests();
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('stores only validated pending suggestions with scan metadata', async () => {
    const created = await createSourceScanSuggestionsFromCandidates('scan-test', [
      {
        title: 'Example Engineering',
        homepage_url: 'https://example.org',
        feed_url: 'https://example.org/feed.xml',
        evidence_url: 'https://example.org',
        pillar_slugs: ['software-engineering'],
        reason: 'Official engineering feed with durable posts.',
        confidence: 88,
      },
    ]);

    const suggestions = getDb().select().from(sourceSuggestions).all();

    expect(created).toBe(1);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]).toMatchObject({
      sourceUrl: 'https://example.org/feed.xml',
      scanRunId: 'scan-test',
      validationStatus: 'success',
      status: 'pending',
      score: 88,
    });
  });

  it('pauses seeded official sources and removes owner-managed sources after repeated AI-assessed failures', () => {
    insertFailingSource({
      sourceId: 'official-repeated-failure',
      isUserManaged: false,
      consecutiveFailures: REPEATED_FAILURES,
    });
    insertFailingSource({
      sourceId: 'owner-repeated-failure',
      isUserManaged: true,
      consecutiveFailures: REPEATED_FAILURES,
    });

    const removed = applySourceScanRemovals([
      {
        source_id: 'official-repeated-failure',
        reason: 'Repeated local failures and unstable upstream feed.',
      },
      {
        source_id: 'owner-repeated-failure',
        reason: 'Repeated local failures and unstable upstream feed.',
      },
    ]);
    const officialSource = getDb()
      .select({ isEnabled: sources.isEnabled })
      .from(sources)
      .where(eq(sources.id, 'official-repeated-failure'))
      .get();
    const ownerSource = getDb()
      .select({ id: sources.id })
      .from(sources)
      .where(eq(sources.id, 'owner-repeated-failure'))
      .get();

    expect(removed).toBe(2);
    expect(officialSource?.isEnabled).toBe(false);
    expect(ownerSource).toBeUndefined();
  });

  it('ignores AI removal requests for sources below the repeated-failure threshold', () => {
    insertFailingSource({
      sourceId: 'low-failure-source',
      isUserManaged: true,
      consecutiveFailures: LOW_FAILURES,
    });

    const removed = applySourceScanRemovals([
      {
        source_id: 'low-failure-source',
        reason: 'Model requested removal, but local threshold is not met.',
      },
    ]);
    const source = getDb()
      .select({ isEnabled: sources.isEnabled })
      .from(sources)
      .where(eq(sources.id, 'low-failure-source'))
      .get();

    expect(removed).toBe(0);
    expect(source?.isEnabled).toBe(true);
  });
});
