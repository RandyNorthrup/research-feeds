import path from 'node:path';

import { expect, test } from '@playwright/test';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { itemPillars, items, sources } from '@/lib/db/schema';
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
  await expect(page.getByRole('button', { name: 'Refresh feeds' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Add Source' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Mute Rules' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Maintenance' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Score sources' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verify restore' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Curate with AI' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Run AI evals' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'AI Review Tools' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Similar Items' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2, name: 'Content Exports' })).toHaveCount(0);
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
  await page.goto('/');

  await page.getByPlaceholder('Source name').fill(sourceName);
  await page
    .getByPlaceholder('https://example.com/feed.xml')
    .fill(`https://example.com/${Date.now()}.xml`);
  await page.getByRole('button', { name: 'Save source' }).click();

  await expect(page).toHaveURL(/source=success/);
  await expect(page.getByText(sourceName).first()).toBeVisible();
});

test('pillar controls update the selected feed scope', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('link', { name: 'Cybersecurity', exact: true }).click();
  await expect(page).toHaveURL(/pillars=cybersecurity/);
  await expect(page.getByText('Showing 1 pillar')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cybersecurity', exact: true })).toHaveClass(
    /pill-link--selected/,
  );
  await expect(
    page.getByRole('link', { name: 'Artificial Intelligence', exact: true }),
  ).not.toHaveClass(/pill-link--selected/);

  await page.getByRole('link', { name: 'Add Machine Learning', exact: true }).click();
  await expect(page).toHaveURL(/pillars=cybersecurity,machine-learning/);
  await expect(page.getByText('Showing 2 pillars')).toBeVisible();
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

  await page.getByRole('link', { name: /Saved For Later/ }).click();
  await expect(page).toHaveURL(/view=saved/);
  await expect(page.getByRole('heading', { level: 2, name: 'Saved For Later' })).toBeVisible();
  card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Unsave' }).click();
  await expect(page).toHaveURL(/feedback=unsave/);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);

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

test('AI eval route runs without live OpenAI access', async ({ request }) => {
  const response = await request.post('/api/ai/evals', { maxRedirects: 0 });

  expect(response.status()).toBe(303);
  expect(response.headers().location).toContain('evals=success');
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
    await page.screenshot({
      path: `test-results/dashboard-${viewport.width}.png`,
      fullPage: true,
    });
  }
});
