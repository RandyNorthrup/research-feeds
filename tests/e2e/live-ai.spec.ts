import { expect, test } from '@playwright/test';
import type { APIRequestContext } from '@playwright/test';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiItemScores, itemPillars, items, sources } from '@/lib/db/schema';
import { upsertOwnerSource } from '@/lib/sources/manage';

const LIVE_E2E_ENABLED = process.env.LIVE_E2E === 'true' && Boolean(process.env.OPENAI_API_KEY);
const MIN_LIVE_ITEMS = 1;
const LIVE_TEST_TIMEOUT_MS = 120_000;
const LIVE_REQUEST_TIMEOUT_MS = 90_000;
const E2E_DATABASE_PATH = 'test-results/e2e-runtime/in-the-know.db';
const SUMMARY_PILLAR = 'software-engineering';
const SUMMARY_ARTICLE_URL = 'https://www.rfc-editor.org/rfc/rfc9110.html';
const FIXTURE_PILLAR_SCORE = 1_000;

test.skip(!LIVE_E2E_ENABLED, 'Live AI e2e requires LIVE_E2E=true and OPENAI_API_KEY.');
test.setTimeout(LIVE_TEST_TIMEOUT_MS);

async function verifyOpenAiKey(request: APIRequestContext) {
  await request.post('/api/preferences/settings', {
    form: {
      intent: 'test-openai-key',
      returnView: 'settings',
    },
    timeout: LIVE_REQUEST_TIMEOUT_MS,
  });
  const settingsResponse = await request.get('/api/preferences/settings');
  expect(settingsResponse.ok()).toBeTruthy();
  const body = (await settingsResponse.json()) as {
    settings: { openAiApiKeyReady: boolean; openAiApiKeyTestStatus: string };
  };
  expect(body.settings.openAiApiKeyTestStatus).toBe('success');
  expect(body.settings.openAiApiKeyReady).toBe(true);
}

function seedSummaryFixture() {
  process.env.DATABASE_PATH ??= E2E_DATABASE_PATH;
  runMigrations();
  const timestamp = Date.now();
  const sourceUrl = `https://www.rfc-editor.org/e2e-feed-${timestamp}.xml`;
  upsertOwnerSource({
    name: `RFC Editor E2E ${timestamp}`,
    url: sourceUrl,
    homepageUrl: 'https://www.rfc-editor.org',
    description: 'E2E public article source for live AI summary testing.',
    pillarSlugs: [SUMMARY_PILLAR],
  });
  const sourceId = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, sourceUrl))
    .get()?.id;
  if (sourceId === undefined) {
    throw new Error('Live summary source was not created.');
  }

  const title = `E2E live summary item ${timestamp}`;
  const itemId = `e2e-live-summary-${timestamp}`;
  const now = new Date().toISOString();
  getDb()
    .insert(items)
    .values({
      id: itemId,
      sourceId,
      title,
      url: SUMMARY_ARTICLE_URL,
      canonicalUrl: `${SUMMARY_ARTICLE_URL}#${itemId}`,
      author: null,
      excerpt: 'Fixture item for live OpenAI article TLDR summary and HTML export.',
      publishedAt: now,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .run();
  getDb()
    .insert(itemPillars)
    .values({ itemId, pillarSlug: SUMMARY_PILLAR, score: FIXTURE_PILLAR_SCORE })
    .run();

  return { itemId, title };
}

test('curates a seeded public article item with OpenAI', async ({ request }) => {
  await verifyOpenAiKey(request);
  const fixture = seedSummaryFixture();

  const aiResponse = await request.get('/api/ai/curate', { timeout: LIVE_REQUEST_TIMEOUT_MS });
  expect(aiResponse.ok()).toBeTruthy();
  const aiBody = (await aiResponse.json()) as {
    status: string;
    itemsScored: number;
    errorMessage: string | null;
  };
  expect(aiBody.errorMessage).toBeNull();
  expect(aiBody.status).toBe('success');
  expect(aiBody.itemsScored).toBeGreaterThanOrEqual(MIN_LIVE_ITEMS);
  const score = getDb()
    .select({ itemId: aiItemScores.itemId })
    .from(aiItemScores)
    .where(eq(aiItemScores.itemId, fixture.itemId))
    .get();
  expect(score?.itemId).toBe(fixture.itemId);
});

test('summarizes a public article with OpenAI and exports referenced HTML', async ({
  page,
  request,
}) => {
  await verifyOpenAiKey(request);
  const fixture = seedSummaryFixture();
  await page.goto(`/?pillars=${SUMMARY_PILLAR}`);

  const card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'AI summary' })).toBeVisible();
  await card.getByRole('button', { name: 'AI summary' }).click();
  await expect(card.getByLabel('AI summary')).toBeVisible({ timeout: LIVE_REQUEST_TIMEOUT_MS });

  const exportLink = card.getByRole('link', { name: 'Export HTML' });
  await expect(exportLink).toBeVisible();
  const exportHref = await exportLink.getAttribute('href');
  expect(exportHref).toContain('/api/ai/summarize/export');
  const exportResponse = await request.get(exportHref ?? '', { timeout: LIVE_REQUEST_TIMEOUT_MS });
  expect(exportResponse.ok()).toBeTruthy();
  const html = await exportResponse.text();
  expect(html).toContain('<h2>TLDR</h2>');
  expect(html).toContain('<h2>References</h2>');
  expect(html).toContain(SUMMARY_ARTICLE_URL);
});
