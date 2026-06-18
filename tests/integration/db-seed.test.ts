import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetEnvForTests } from '@/lib/config/env';
import { closeDbForTests, getDb } from '@/lib/db/client';
import {
  appMetrics,
  aiUsageEvents,
  appSettings,
  backupRuns,
  favoriteLists,
  muteRules,
  promptVersions,
  restoreRuns,
  sourceQualitySnapshots,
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
  saveFavoriteList,
  saveOpenAiApiKey,
  setKeywordPillarFallbackEnabled,
} from '@/lib/dashboard/preferences';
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
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'in-the-know-db-'));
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

  it('creates schema and seeds public sources idempotently', () => {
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
    expect(db.select({ key: appSettings.key }).from(appSettings).all()).toEqual([]);
    expect(db.select({ id: sourceSuggestions.id }).from(sourceSuggestions).all()).toEqual([]);
  });

  it('preserves owner-disabled seeded sources across reseeding', () => {
    seedSources();
    expect(setSourceEnabled('hacker-news-main', false).status).toBe('success');
    seedSources();

    const row = getDb()
      .select({ isEnabled: sources.isEnabled })
      .from(sources)
      .where(eq(sources.id, 'hacker-news-main'))
      .get();

    expect(row?.isEnabled).toBe(false);
  });

  it('manages owner sources and OPML without network calls', () => {
    seedSources();
    const source = upsertOwnerSource({
      name: 'Example Feed',
      url: 'https://example.com/feed.xml',
      homepageUrl: 'https://example.com',
      description: 'Example public feed',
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
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(false);
    expect(getAppSettings().openAiApiKeyConfigured).toBe(false);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
    expect(setKeywordPillarFallbackEnabled(true).status).toBe('success');
    expect(getAppSettings().keywordPillarFallbackEnabled).toBe(true);
    expect(saveOpenAiApiKey('not-a-key').status).toBe('failed');
    expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
    expect(getAppSettings().openAiApiKeyConfigured).toBe(true);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
    expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
    expect(getAppSettings().openAiApiKeyReady).toBe(true);
    expect(clearStoredOpenAiApiKey().status).toBe('success');
    expect(getAppSettings().openAiApiKeyConfigured).toBe(false);
    expect(getAppSettings().openAiApiKeyReady).toBe(false);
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
