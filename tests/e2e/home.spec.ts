import path from 'node:path';

import { expect, test } from '@playwright/test';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { itemPillars, items, sources } from '@/lib/db/schema';
import {
  clearStoredOpenAiApiKey,
  recordOpenAiApiKeyTestResult,
  saveOpenAiApiKey,
} from '@/lib/dashboard/preferences';
import { upsertOwnerSource } from '@/lib/sources/manage';

const E2E_DATABASE_PATH = path.resolve('test-results/e2e-runtime/in-the-know.db');
const FIXTURE_PILLAR = 'artificial-intelligence';

function seedFeedbackFixture() {
  process.env.DATABASE_PATH ??= E2E_DATABASE_PATH;
  runMigrations();
  const timestamp = Date.now();
  const sourceUrl = `https://example.com/e2e-${timestamp}.xml`;
  upsertOwnerSource({
    name: `E2E Feedback ${timestamp}`,
    url: sourceUrl,
    homepageUrl: 'https://example.com',
    description: 'E2E feedback source',
    pillarSlugs: [FIXTURE_PILLAR],
  });
  const sourceId = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, sourceUrl))
    .get()?.id;
  if (sourceId === undefined) {
    throw new Error('E2E feedback source was not created.');
  }

  const title = `E2E feedback item ${timestamp}`;
  const itemId = `e2e-feedback-${timestamp}`;
  const now = new Date().toISOString();
  getDb()
    .insert(items)
    .values({
      id: itemId,
      sourceId,
      title,
      url: `https://example.com/e2e-item-${timestamp}`,
      canonicalUrl: `https://example.com/e2e-item-${timestamp}`,
      author: null,
      excerpt: 'Fixture item for save, hide, more, and less feedback.',
      publishedAt: now,
      firstSeenAt: now,
      lastSeenAt: now,
    })
    .run();
  getDb().insert(itemPillars).values({ itemId, pillarSlug: FIXTURE_PILLAR, score: 95 }).run();

  return { title };
}

test('home page renders the dashboard shell', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'In The Know' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Pillars' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Curated Feed' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Saved For Later/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Status' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Refresh feeds' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Curate pillars' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Featured set' })).toHaveCount(0);
  await expect(page.getByRole('link', { exact: true, name: 'Select all' })).toBeVisible();
  await expect(page.getByRole('link', { exact: true, name: 'Deselect all' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Add Source' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mute Rules' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Maintenance' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Score sources' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Verify restore' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Backup now' })).toHaveCount(0);
  const statusBar = page.locator('footer[aria-label="Status bar"]');
  await expect(statusBar).toBeVisible();
  await expect(statusBar.getByText(/sources/)).toBeVisible();
  await expect(statusBar.getByText(/shown/)).toBeVisible();

  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page).toHaveURL(/view=settings/);
  await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Add Source' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Mute Rules' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'OpenAI' })).toBeVisible();
  await expect(page.getByLabel('API key')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save and test API key' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Classification' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Keyword fallback' })).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Refresh feeds' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Status' }).click();
  await expect(page).toHaveURL(/view=status/);
  await expect(page.getByRole('heading', { level: 2, name: 'Status' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Maintenance' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Metrics' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Source Health' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Score sources' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verify restore' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Backup now' })).toHaveCount(0);
});

test('health endpoint returns ok with a version', async ({ request }) => {
  const response = await request.get('/api/health');

  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { status: string; version: string; db: string };
  expect(body.status).toBe('ok');
  expect(body.db).toBe('ok');
  expect(typeof body.version).toBe('string');
});

test('owner can add a local source record without source credentials', async ({ page }) => {
  const sourceName = `E2E Source ${Date.now()}`;
  await page.goto('/?view=settings');

  await page.getByPlaceholder('Source name').fill(sourceName);
  await page
    .getByPlaceholder('https://example.com/feed.xml')
    .fill(`https://example.com/${Date.now()}.xml`);
  await page.getByRole('button', { name: 'Save source' }).click();

  await expect(page).toHaveURL(/source=success/);
  await expect(page).toHaveURL(/view=settings/);
  const response = await page.request.get('/api/sources');
  const body = (await response.json()) as { sources: readonly { name: string }[] };
  expect(body.sources.map((source) => source.name)).toContain(sourceName);
});

test('pillar checkboxes update the selected feed scope', async ({ page }) => {
  await page.goto('/');

  const technologySummary = page.getByText('Technology');
  const artificialIntelligence = page.getByRole('checkbox', {
    name: 'Artificial Intelligence',
  });
  const cloudComputing = page.getByRole('checkbox', { name: 'Cloud Computing' });

  await expect(artificialIntelligence).toBeChecked();
  await expect(cloudComputing).not.toBeChecked();

  await cloudComputing.check();
  await expect(page).toHaveURL(/pillars=.*cloud-computing/);
  await expect(page.getByText('Showing 9 pillars')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cloud Computing' })).toBeChecked();

  await page.getByRole('link', { exact: true, name: 'Select all' }).click();
  await expect(page.getByText('Showing 71 pillars')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Cloud Computing' })).toBeChecked();

  await page.getByRole('link', { exact: true, name: 'Deselect all' }).click();
  await expect(page).toHaveURL(/pillars=none/);
  await expect(page.getByText('Showing 0 pillars')).toBeVisible();
  await technologySummary.click();
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).not.toBeChecked();

  await page.goto('/');
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Cloud Computing' }).check();
  await page.getByRole('checkbox', { name: 'Artificial Intelligence' }).uncheck();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('pillars') ?? '')
    .not.toContain('artificial-intelligence');
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).not.toBeChecked();

  await technologySummary.click();
  await expect(page.getByRole('checkbox', { name: 'Cloud Computing' })).not.toBeVisible();
});

test('save moves fixture items without leaving the feed', async ({ page }) => {
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);
  const feedUrl = page.url();

  let card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(feedUrl);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Saved For Later\s+1/ })).toBeVisible();

  await page.getByRole('link', { name: /Saved For Later/ }).click();
  await expect(page).toHaveURL(/view=saved/);
  await expect(page.getByRole('heading', { level: 2, name: 'Saved For Later' })).toBeVisible();
  card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Unsave' }).click();
  await expect(page).toHaveURL(/feedback=unsave/);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Saved For Later\s+0/ })).toBeVisible();

  await page.getByRole('link', { name: /Curated Feed/ }).click();
  await expect(page.locator('article').filter({ hasText: fixture.title }).first()).toBeVisible();
});

test('owner feedback controls tune and hide fixture items', async ({ page }) => {
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  let card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();

  await card.getByRole('button', { name: 'More like this' }).click();
  await expect(page).toHaveURL(/feedback=more_like_this/);
  card = page.locator('article').filter({ hasText: fixture.title }).first();
  await card.getByRole('button', { name: 'Less like this' }).click();
  await expect(page).toHaveURL(/feedback=less_like_this/);
  card = page.locator('article').filter({ hasText: fixture.title }).first();
  await card.getByRole('button', { name: 'Hide' }).click();
  await expect(page).toHaveURL(/feedback=hide/);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);
});

test('AI summary button is hidden until the API key test succeeds', async ({ page }) => {
  clearStoredOpenAiApiKey();
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  const card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'AI summary' })).toHaveCount(0);
});

test('AI summary button is visible after the API key test succeeds', async ({ page }) => {
  expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
  expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  const card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'AI summary' })).toBeVisible();
});

test('saved articles keep the AI summary action after the API key test succeeds', async ({
  page,
}) => {
  expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
  expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  const feedCard = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(feedCard).toBeVisible();
  await feedCard.getByRole('button', { name: 'Save' }).click();
  await page.getByRole('link', { name: /Saved For Later/ }).click();

  const savedCard = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(savedCard).toBeVisible();
  await expect(savedCard.getByRole('button', { name: 'AI summary' })).toBeVisible();
});

test('security headers include a nonce-based content security policy', async ({ request }) => {
  const response = await request.get('/');
  const csp = response.headers()['content-security-policy'];

  expect(csp).toBeDefined();
  expect(csp).toContain("default-src 'self'");
  expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  expect(csp).not.toContain("'unsafe-inline'");
});

test('dashboard has no horizontal overflow on desktop or mobile', async ({ page }) => {
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
    const footerOverlap = await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
      const lastCard = document.querySelector('.item-card:last-of-type');
      const footer = document.querySelector('footer[aria-label="Status bar"]');
      if (lastCard === null || footer === null) {
        return false;
      }

      return lastCard.getBoundingClientRect().bottom > footer.getBoundingClientRect().top;
    });
    expect(footerOverlap).toBe(false);
    await page.screenshot({
      path: `test-results/dashboard-${viewport.width}.png`,
      fullPage: true,
    });
  }
});
