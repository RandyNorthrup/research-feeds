import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/feed/export/route';
import { resetEnvForTests } from '@/lib/config/env';
import { closeDbForTests, getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiArticleSummaries, aiRuns, itemPillars, items, sources } from '@/lib/db/schema';

let tempDir: string;

function insertFeedExportFixture() {
  runMigrations();
  const now = new Date().toISOString();
  getDb()
    .insert(sources)
    .values({
      id: 'feed-export-source',
      name: 'Feed Export Source',
      url: 'https://example.com/feed-export.xml',
      homepageUrl: 'https://example.com',
      kind: 'rss',
      description: 'Feed export fixture source',
      isEnabled: true,
      isUserManaged: true,
      cooldownUntil: null,
      lastTestedAt: null,
      lastTestStatus: 'never',
      lastTestError: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  getDb()
    .insert(items)
    .values({
      id: 'feed-export-item',
      sourceId: 'feed-export-source',
      title: 'Exported Feed Item',
      url: 'https://example.com/exported-article',
      canonicalUrl: 'https://example.com/exported-article',
      author: null,
      excerpt: 'Exported feed item excerpt.',
      publishedAt: now,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .run();
  getDb()
    .insert(itemPillars)
    .values({ itemId: 'feed-export-item', pillarSlug: 'artificial-intelligence', score: 95 })
    .run();
  getDb()
    .insert(aiRuns)
    .values({
      id: 'feed-export-run',
      startedAt: now,
      finishedAt: now,
      status: 'success',
      model: 'gpt-5.4-mini',
      promptVersion: 'fixture',
      itemsAttempted: 1,
      itemsScored: 1,
      errorMessage: null,
    })
    .run();
  getDb()
    .insert(aiArticleSummaries)
    .values({
      itemId: 'feed-export-item',
      runId: 'feed-export-run',
      title: 'Exported Feed Item',
      tldr: 'Feed export summary.',
      summaryHtml: '<p>Feed export summary.</p>',
      referenceLinksJson: JSON.stringify([
        { title: 'Original article', url: 'https://example.com/exported-article' },
      ]),
      sourceUrl: 'https://example.com/exported-article',
      generatedAt: now,
    })
    .run();
}

describe('feed item export route', () => {
  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'research-feeds-feed-export-'));
    vi.stubEnv('DATABASE_PATH', path.join(tempDir, 'test.db'));
    resetEnvForTests();
  });

  afterEach(() => {
    closeDbForTests();
    resetEnvForTests();
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('exports one feed item with source, linked heading, article URL, and TLDR', async () => {
    insertFeedExportFixture();

    const response = GET(new Request('http://localhost/api/feed/export?itemId=feed-export-item'));
    const html = await response.text();
    const sourceIndex = html.indexOf('<p class="source">Feed Export Source</p>');
    const titleIndex = html.indexOf('>Exported Feed Item</a></h1>');
    const linkIndex = html.indexOf('https://example.com/exported-article');
    const tldrIndex = html.indexOf('<h2>TLDR</h2>');

    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain(
      'research-feeds-exported-feed-item.html',
    );
    expect(sourceIndex).toBeGreaterThan(-1);
    expect(titleIndex).toBeGreaterThan(sourceIndex);
    expect(linkIndex).toBeGreaterThan(sourceIndex);
    expect(tldrIndex).toBeGreaterThan(titleIndex);
    expect(tldrIndex).toBeGreaterThan(linkIndex);
    expect(html).toContain('<p>Feed export summary.</p>');
  });

  it('rejects export requests without an item id', async () => {
    const response = GET(new Request('http://localhost/api/feed/export'));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: 'Missing itemId.' });
  });
});
