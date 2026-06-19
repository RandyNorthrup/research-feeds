import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/ai/summarize/share/route';
import { resetEnvForTests } from '@/lib/config/env';
import { closeDbForTests, getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiArticleSummaries, aiRuns, itemPillars, items, sources } from '@/lib/db/schema';

let tempDir: string;

function insertCachedSummaryFixture() {
  runMigrations();
  const now = new Date().toISOString();
  getDb()
    .insert(sources)
    .values({
      id: 'share-source',
      name: 'Share Source',
      url: 'https://example.com/feed.xml',
      homepageUrl: 'https://example.com',
      kind: 'rss',
      description: 'Share source fixture',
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
      id: 'share-item',
      sourceId: 'share-source',
      title: 'Cached Share Item',
      url: 'https://example.com/article',
      canonicalUrl: 'https://example.com/article',
      author: null,
      excerpt: 'Cached article share fixture.',
      publishedAt: now,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .run();
  getDb()
    .insert(itemPillars)
    .values({ itemId: 'share-item', pillarSlug: 'artificial-intelligence', score: 95 })
    .run();
  getDb()
    .insert(aiRuns)
    .values({
      id: 'share-run',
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
      itemId: 'share-item',
      runId: 'share-run',
      title: 'Cached Share Item',
      tldr: 'Cached summary for email share.',
      summaryHtml: '<p>Cached summary for email share.</p>',
      referenceLinksJson: JSON.stringify([
        { title: 'Original article', url: 'https://example.com/article' },
      ]),
      sourceUrl: 'https://example.com/article',
      generatedAt: now,
    })
    .run();
}

describe('article summary share route', () => {
  beforeEach(() => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), 'research-feeds-share-'));
    vi.stubEnv('DATABASE_PATH', path.join(tempDir, 'test.db'));
    resetEnvForTests();
  });

  afterEach(() => {
    closeDbForTests();
    resetEnvForTests();
    vi.unstubAllEnvs();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('returns a mailto email from a cached summary without generating a new one', async () => {
    insertCachedSummaryFixture();
    const formData = new FormData();
    formData.set('itemId', 'share-item');

    const response = await POST(
      new Request('http://localhost/api/ai/summarize/share', {
        method: 'POST',
        body: formData,
        headers: { accept: 'application/json' },
      }),
    );
    const body = (await response.json()) as {
      share: { body: string; mailtoHref: string; subject: string };
      summary: { tldr: string };
    };

    expect(response.status).toBe(200);
    expect(body.summary.tldr).toBe('Cached summary for email share.');
    expect(body.share.subject).toBe('Research Feeds: Cached Share Item');
    expect(body.share.body).toContain('Share Source\nCached Share Item');
    expect(body.share.body).toContain('https://example.com/article');
    expect(body.share.body).toContain('TLDR\nCached summary for email share.');
    expect(body.share.body).not.toContain('Labels:');
    expect(body.share.body).not.toContain('Article Link:');
    expect(decodeURIComponent(body.share.mailtoHref)).toContain(
      'Cached Share Item\nhttps://example.com/article',
    );
    expect(body.share.mailtoHref).not.toContain('/api/ai/summarize/export');
  });

  it('rejects invalid form posts without throwing', async () => {
    runMigrations();

    const response = await POST(
      new Request('http://localhost/api/ai/summarize/share', {
        method: 'POST',
        headers: { accept: 'application/json' },
      }),
    );
    const body = (await response.json()) as { error: string };

    expect(response.status).toBe(400);
    expect(body.error).toBe('Invalid form data.');
  });
});
