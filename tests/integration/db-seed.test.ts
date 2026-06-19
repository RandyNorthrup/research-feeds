import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetEnvForTests } from '@/lib/config/env';
import { closeDbForTests, getDb } from '@/lib/db/client';
import {
  appMetrics,
  aiRuns,
  aiUsageEvents,
  appSettings,
  backupRuns,
  favoriteLists,
  itemPillars,
  items,
  muteRules,
  promptVersions,
  restoreRuns,
  sourceQualitySnapshots,
  sourceScanRuns,
  sourceSuggestions,
  sources,
} from '@/lib/db/schema';
import {
  activateFavoriteList,
  addMuteRule,
  clearStoredOpenAiApiKey,
  getAppSettings,
  listFavoriteLists,
  listMuteRules,
  recordOpenAiApiKeyTestResult,
  resetKeywordPillarFallbackToAutomatic,
  saveFavoriteList,
  saveOpenAiApiKey,
  setDailyRefreshSchedule,
  setKeywordPillarFallbackEnabled,
} from '@/lib/dashboard/preferences';
import { getDashboardData } from '@/lib/dashboard/data';
import { recordFeedback } from '@/lib/dashboard/feedback';
import { createDatabaseBackup } from '@/lib/maintenance/backup';
import { verifyLatestBackupRestore } from '@/lib/maintenance/restore';
import { exportOpml, importOpml, setSourceEnabled, upsertOwnerSource } from '@/lib/sources/manage';
import {
  listSourceQualitySnapshots,
  pauseLowQualitySources,
  refreshSourceQualitySnapshots,
} from '@/lib/sources/quality';
import { approveSourceSuggestion, rejectSourceSuggestion } from '@/lib/sources/suggestions';
import { seedSources } from '@/lib/sources/seed';

let tempDir: string;

describe('database seed', () => {
  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'research-feeds-db-'));
    vi.stubEnv('DATABASE_PATH', path.join(tempDir, 'test.db'));
    vi.stubEnv('BACKUP_DIR', path.join(tempDir, 'backups'));
    vi.stubEnv('BACKUP_RETENTION_DAYS', '30');
    resetEnvForTests();
  });

  afterEach(() => {
    closeDbForTests();
    resetEnvForTests();
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('creates schema and seeds official sources idempotently', () => {
    seedSources();
    seedSources();

    const rows = getDb().select({ id: sources.id }).from(sources).all();
    const db = getDb();

    expect(rows.length).toBeGreaterThan(10);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    expect(db.select({ id: aiUsageEvents.id }).from(aiUsageEvents).all()).toEqual([]);
    expect(db.select({ id: promptVersions.id }).from(promptVersions).all()).toEqual([]);
    expect(db.select({ id: favoriteLists.id }).from(favoriteLists).all()).toEqual([]);
    expect(db.select({ id: muteRules.id }).from(muteRules).all()).toEqual([]);
    expect(db.select({ id: backupRuns.id }).from(backupRuns).all()).toEqual([]);
    expect(
      db.select({ sourceId: sourceQualitySnapshots.sourceId }).from(sourceQualitySnapshots).all(),
    ).toEqual([]);
    expect(db.select({ id: restoreRuns.id }).from(restoreRuns).all()).toEqual([]);
    expect(db.select({ id: appMetrics.id }).from(appMetrics).all()).toEqual([]);
    expect(db.select({ id: sourceScanRuns.id }).from(sourceScanRuns).all()).toEqual([]);
    expect(db.select({ key: appSettings.key }).from(appSettings).all()).toEqual([]);
    expect(db.select({ id: sourceSuggestions.id }).from(sourceSuggestions).all()).toEqual([]);
  });

  it('shows latest real AI run instead of later no-op skipped runs', () => {
    seedSources();
    const db = getDb();
    db.insert(aiRuns)
      .values({
        id: 'real-ai-run',
        startedAt: '2026-06-19T00:00:00.000Z',
        finishedAt: '2026-06-19T00:00:01.000Z',
        status: 'success',
        model: 'gpt-5.4-mini',
        promptVersion: 'test',
        itemsAttempted: 1,
        itemsScored: 1,
        errorMessage: null,
      })
      .run();
    db.insert(aiRuns)
      .values({
        id: 'skipped-ai-run',
        startedAt: '2026-06-19T00:01:00.000Z',
        finishedAt: '2026-06-19T00:01:01.000Z',
        status: 'skipped',
        model: 'gpt-5.4-mini',
        promptVersion: 'test',
        itemsAttempted: 0,
        itemsScored: 0,
        errorMessage: 'AI daily item limit reached.',
      })
      .run();

    expect(getDashboardData(['software-engineering']).latestAiRun).toMatchObject({
      status: 'success',
      itemsScored: 1,
    });
  });

  it('preserves owner-disabled seeded sources across reseeding', () => {
    seedSources();
    expect(setSourceEnabled('nature-current', false).status).toBe('success');
    seedSources();

    const row = getDb()
      .select({ isEnabled: sources.isEnabled })
      .from(sources)
      .where(eq(sources.id, 'nature-current'))
      .get();

    expect(row?.isEnabled).toBe(false);
  });

  it('manages owner sources and OPML without network calls', () => {
    seedSources();
    const source = upsertOwnerSource({
      name: 'Example Feed',
      url: 'https://example.com/feed.xml',
      homepageUrl: 'https://example.com',
      description: 'Example official research source',
      pillarSlugs: ['software-engineering'],
    });

    expect(source.status).toBe('success');
    const imported = importOpml(
      `
        <opml version="2.0">
          <body>
            <outline text="Good" xmlUrl="https://example.org/rss.xml" />
            <outline text="Bad" xmlUrl="http://localhost/rss.xml" />
          </body>
        </opml>
      `,
      ['artificial-intelligence'],
    );
    const opml = exportOpml();

    expect(imported.status).toBe('success');
    expect(imported.message).toContain('skipped 1');
    expect(opml).toContain('https://example.com/feed.xml');
    expect(opml).toContain('https://example.org/rss.xml');
  });

  it('dedupes feed rows before keyword filtering and pagination', () => {
    seedSources();
    const sourceId = getDb().select({ id: sources.id }).from(sources).limit(1).get()?.id;
    if (sourceId === undefined) {
      throw new Error('Seeded source missing.');
    }

    const now = new Date().toISOString();
    for (let index = 0; index < 25; index += 1) {
      const itemId = `feed-page-fixture-${index}`;
      getDb()
        .insert(items)
        .values({
          id: itemId,
          sourceId,
          title: `Needle feed item ${index}`,
          url: `https://example.com/feed-page-fixture-${index}`,
          canonicalUrl: `https://example.com/feed-page-fixture-${index}`,
          author: null,
          excerpt: 'Needle pagination fixture.',
          publishedAt: now,
          firstSeenAt: now,
          lastSeenAt: now,
        })
        .run();
      getDb()
        .insert(itemPillars)
        .values({
          itemId,
          pillarSlug: 'artificial-intelligence',
          score: 100 - index,
        })
        .run();

      if (index === 0) {
        getDb()
          .insert(itemPillars)
          .values({
            itemId,
            pillarSlug: 'machine-learning',
            score: 99,
          })
          .run();
      }
    }

    const pageOne = getDashboardData(['artificial-intelligence', 'machine-learning'], {
      includeAiFeatures: false,
      feedFilters: { page: 1, pageSize: 10, searchKeywords: ['needle'] },
    });
    const pageTwo = getDashboardData(['artificial-intelligence', 'machine-learning'], {
      includeAiFeatures: false,
      feedFilters: { page: 2, pageSize: 10, searchKeywords: ['needle'] },
    });
    const pageThree = getDashboardData(['artificial-intelligence', 'machine-learning'], {
      includeAiFeatures: false,
      feedFilters: { page: 3, pageSize: 10, searchKeywords: ['needle'] },
    });
    const allIds = [...pageOne.items, ...pageTwo.items, ...pageThree.items].map((item) => item.id);

    expect(pageOne.feedPagination.totalItems).toBe(25);
    expect(pageOne.items).toHaveLength(10);
    expect(pageTwo.items).toHaveLength(10);
    expect(pageThree.items).toHaveLength(5);
    expect(new Set(allIds).size).toBe(allIds.length);
    expect(pageOne.items[0]?.pillarSlugs).toEqual(['artificial-intelligence', 'machine-learning']);
  });

  it('filters and paginates saved items with feed filter options', () => {
    seedSources();
    const sourceId = getDb().select({ id: sources.id }).from(sources).limit(1).get()?.id;
    if (sourceId === undefined) {
      throw new Error('Seeded source missing.');
    }

    const now = new Date().toISOString();
    for (let index = 0; index < 12; index += 1) {
      const itemId = `saved-page-fixture-${index}`;
      getDb()
        .insert(items)
        .values({
          id: itemId,
          sourceId,
          title: `Saved needle item ${index}`,
          url: `https://example.com/saved-page-fixture-${index}`,
          canonicalUrl: `https://example.com/saved-page-fixture-${index}`,
          author: null,
          excerpt: 'Saved needle pagination fixture.',
          publishedAt: now,
          firstSeenAt: now,
          lastSeenAt: now,
        })
        .run();
      getDb()
        .insert(itemPillars)
        .values({
          itemId,
          pillarSlug: 'artificial-intelligence',
          score: 100 - index,
        })
        .run();
      recordFeedback(itemId, 'save');
    }

    const pageOne = getDashboardData(['artificial-intelligence'], {
      includeAiFeatures: false,
      feedFilters: { page: 1, pageSize: 10, searchKeywords: ['saved needle'] },
    });
    const pageTwo = getDashboardData(['artificial-intelligence'], {
      includeAiFeatures: false,
      feedFilters: { page: 2, pageSize: 10, searchKeywords: ['saved needle'] },
    });

    expect(pageOne.savedTotalItems).toBe(12);
    expect(pageOne.savedPagination.totalItems).toBe(12);
    expect(pageOne.savedPagination.totalPages).toBe(2);
    expect(pageOne.savedItems).toHaveLength(10);
    expect(pageTwo.savedItems).toHaveLength(2);
  });

  it('persists favorite lists and mute rules', () => {
    seedSources();
    expect(
      saveFavoriteList({
        name: 'AI scan',
        pillarSlugs: ['artificial-intelligence', 'machine-learning'],
      }).status,
    ).toBe('success');
    const favorite = listFavoriteLists()[0];
    expect(favorite?.pillarSlugs).toContain('artificial-intelligence');
    expect(favorite === undefined ? 'failed' : activateFavoriteList(favorite.id).status).toBe(
      'success',
    );

    expect(addMuteRule('Spoiler').status).toBe('success');
    expect(listMuteRules()[0]?.term).toBe('spoiler');
    expect(getAppSettings().dailyRefreshTime).toBe('06:00');
    expect(getAppSettings().dailyRefreshTimeZone).toBe('America/Los_Angeles');
    expect(setDailyRefreshSchedule('21:30', 'America/New_York').status).toBe('success');
    expect(getAppSettings().dailyRefreshTime).toBe('21:30');
    expect(getAppSettings().dailyRefreshTimeZone).toBe('America/New_York');
    expect(setDailyRefreshSchedule('24:00', 'America/New_York').status).toBe('failed');
    expect(getAppSettings().openAiApiKeyConfigured).toBe(false);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(true);
    expect(getAppSettings().keywordPillarFallbackMode).toBe('automatic');
    expect(setKeywordPillarFallbackEnabled(false).status).toBe('success');
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(false);
    expect(getAppSettings().keywordPillarFallbackMode).toBe('manual');
    expect(resetKeywordPillarFallbackToAutomatic().status).toBe('success');
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(true);
    expect(getAppSettings().keywordPillarFallbackMode).toBe('automatic');
    expect(saveOpenAiApiKey('not-a-key').status).toBe('failed');
    expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
    expect(getAppSettings().openAiApiKeyConfigured).toBe(true);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(false);
    expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
    expect(getAppSettings().openAiApiKeyReady).toBe(true);
    expect(clearStoredOpenAiApiKey().status).toBe('success');
    expect(getAppSettings().openAiApiKeyConfigured).toBe(false);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(true);
  });

  it('creates a SQLite backup and verifies restore integrity', () => {
    seedSources();
    const backup = createDatabaseBackup();
    const restore = verifyLatestBackupRestore();

    expect(backup.status).toBe('success');
    expect(existsSync(backup.path)).toBe(true);
    expect(restore.status).toBe('success');
    expect(restore.integrityCheck).toBe('ok');
  });

  it('scores source quality and can pause low-quality sources', () => {
    seedSources();

    const summary = refreshSourceQualitySnapshots();
    const snapshots = listSourceQualitySnapshots();
    const paused = pauseLowQualitySources();

    expect(summary.computed).toBeGreaterThan(10);
    expect(snapshots.length).toBeGreaterThan(0);
    expect(paused.status).toBe('success');
  });

  it('records source suggestion decisions', () => {
    seedSources();
    const db = getDb();
    const now = new Date().toISOString();
    db.insert(sourceSuggestions)
      .values({
        id: 'fixture-suggestion',
        sourceUrl: 'https://example.org/feed.xml',
        title: 'Fixture Suggestion',
        homepageUrl: 'https://example.org',
        pillarSlugsJson: JSON.stringify(['artificial-intelligence']),
        score: 70,
        reason: 'fixture',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(sourceSuggestions)
      .values({
        id: 'fixture-reject-suggestion',
        sourceUrl: 'https://example.net/feed.xml',
        title: 'Reject Suggestion',
        homepageUrl: 'https://example.net',
        pillarSlugsJson: JSON.stringify(['artificial-intelligence']),
        score: 70,
        reason: 'fixture',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      })
      .run();

    expect(approveSourceSuggestion('fixture-suggestion').status).toBe('success');
    expect(rejectSourceSuggestion('fixture-reject-suggestion').status).toBe('success');
  });
});
