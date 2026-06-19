import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { aiArticleSummaries, aiRuns, itemPillars, items, sources } from '@/lib/db/schema';
import {
  clearStoredOpenAiApiKey,
  recordOpenAiApiKeyTestResult,
  resetKeywordPillarFallbackToAutomatic,
  saveOpenAiApiKey,
} from '@/lib/dashboard/preferences';
import { recordFeedback } from '@/lib/dashboard/feedback';
import { upsertOwnerSource } from '@/lib/sources/manage';

const E2E_DATABASE_PATH = path.resolve('test-results/e2e-runtime/research-feeds.db');
const FIXTURE_PILLAR = 'artificial-intelligence';
const SECONDARY_FIXTURE_PILLAR = 'science-general';
const STICKY_GEOMETRY_TOLERANCE_PX = 2;

process.env.DATABASE_PATH = E2E_DATABASE_PATH;

async function readPlainLinkColor(page: Page): Promise<string> {
  return page.evaluate(() => {
    const link = document.createElement('a');
    link.href = '#';
    link.textContent = 'color probe';
    link.style.pointerEvents = 'none';
    link.style.position = 'absolute';
    link.style.visibility = 'hidden';
    document.body.append(link);
    const color = getComputedStyle(link).color;
    link.remove();
    return color;
  });
}

function seedFeedbackFixture() {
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

  return { itemId, title };
}

function seedSummarizedFixture() {
  const fixture = seedFeedbackFixture();
  const now = new Date().toISOString();
  getDb()
    .insert(aiRuns)
    .values({
      id: `e2e-summary-run-${fixture.itemId}`,
      startedAt: now,
      finishedAt: now,
      status: 'success',
      model: 'gpt-5.4-mini',
      promptVersion: 'e2e-summary',
      itemsAttempted: 1,
      itemsScored: 1,
      errorMessage: null,
    })
    .run();
  getDb()
    .insert(aiArticleSummaries)
    .values({
      itemId: fixture.itemId,
      runId: `e2e-summary-run-${fixture.itemId}`,
      title: fixture.title,
      tldr: 'Cached summary for disabled button fixture.',
      summaryHtml: '<p>Cached summary for disabled button fixture.</p>',
      referenceLinksJson: '[]',
      sourceUrl: `https://example.com/e2e-item-${fixture.itemId}`,
      generatedAt: now,
    })
    .run();

  return fixture;
}

function seedFeedFixtures(count: number) {
  runMigrations();
  const timestamp = Date.now();
  const sourceUrl = `https://example.com/e2e-page-${timestamp}.xml`;
  upsertOwnerSource({
    name: `E2E Page ${timestamp}`,
    url: sourceUrl,
    homepageUrl: 'https://example.com',
    description: 'E2E pagination source',
    pillarSlugs: [FIXTURE_PILLAR],
  });
  const sourceId = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, sourceUrl))
    .get()?.id;
  if (sourceId === undefined) {
    throw new Error('E2E pagination source was not created.');
  }

  const now = new Date().toISOString();
  for (let index = 0; index < count; index += 1) {
    const itemId = `e2e-page-${timestamp}-${index}`;
    getDb()
      .insert(items)
      .values({
        id: itemId,
        sourceId,
        title: `E2E page fixture needle ${index}`,
        url: `https://example.com/e2e-page-item-${timestamp}-${index}`,
        canonicalUrl: `https://example.com/e2e-page-item-${timestamp}-${index}`,
        author: null,
        excerpt: 'Needle fixture item for feed pagination and search chips.',
        publishedAt: now,
        firstSeenAt: now,
        lastSeenAt: now,
      })
      .run();
    getDb()
      .insert(itemPillars)
      .values({ itemId, pillarSlug: FIXTURE_PILLAR, score: 100 - index })
      .run();
    if (index === 0) {
      getDb()
        .insert(itemPillars)
        .values({ itemId, pillarSlug: SECONDARY_FIXTURE_PILLAR, score: 98 })
        .run();
    }
  }
}

function seedSavedFixtures(count: number) {
  runMigrations();
  const timestamp = Date.now();
  const keyword = `savedneedle${timestamp}`;
  const sourceUrl = `https://example.com/e2e-saved-${timestamp}.xml`;
  upsertOwnerSource({
    name: `E2E Saved ${timestamp}`,
    url: sourceUrl,
    homepageUrl: 'https://example.com',
    description: 'E2E saved pagination source',
    pillarSlugs: [FIXTURE_PILLAR],
  });
  const sourceId = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, sourceUrl))
    .get()?.id;
  if (sourceId === undefined) {
    throw new Error('E2E saved source was not created.');
  }

  const now = new Date().toISOString();
  for (let index = 0; index < count; index += 1) {
    const itemId = `e2e-saved-${timestamp}-${index}`;
    getDb()
      .insert(items)
      .values({
        id: itemId,
        sourceId,
        title: `E2E saved fixture ${keyword} ${index}`,
        url: `https://example.com/e2e-saved-item-${timestamp}-${index}`,
        canonicalUrl: `https://example.com/e2e-saved-item-${timestamp}-${index}`,
        author: null,
        excerpt: `Saved fixture item for pagination and ${keyword} search.`,
        publishedAt: now,
        firstSeenAt: now,
        lastSeenAt: now,
      })
      .run();
    getDb()
      .insert(itemPillars)
      .values({ itemId, pillarSlug: FIXTURE_PILLAR, score: 100 - index })
      .run();
    recordFeedback(itemId, 'save');
  }

  return { keyword };
}

test('home page renders the dashboard shell', async ({ page }) => {
  clearStoredOpenAiApiKey();
  resetKeywordPillarFallbackToAutomatic();
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'Research Feeds' })).toBeVisible();
  await expect(page.getByText(/official research publications/i)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Areas of Interest' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Curated Feed' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Saved For Later/ })).toBeVisible();
  await expect(page.getByRole('link', { exact: true, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('link', { exact: true, name: 'Status' })).toBeVisible();
  const feedHeader = page.getByRole('region', { name: 'Curated Feed' }).locator('.feed-header');
  const refreshButton = feedHeader.getByRole('button', { name: 'Refresh feeds' });
  await expect(refreshButton).toBeVisible();
  const activeLinkColor = await readPlainLinkColor(page);
  const refreshButtonBox = await refreshButton.boundingBox();
  if (refreshButtonBox === null) {
    throw new Error('Refresh button geometry unavailable.');
  }
  await page.mouse.move(
    refreshButtonBox.x + refreshButtonBox.width / 2,
    refreshButtonBox.y + refreshButtonBox.height / 2,
  );
  await page.mouse.down();
  const activeButtonColor = await refreshButton.evaluate((node) => getComputedStyle(node).color);
  await page.mouse.move(refreshButtonBox.x + refreshButtonBox.width + 20, refreshButtonBox.y);
  await page.mouse.up();
  expect(activeButtonColor).toBe(activeLinkColor);
  await expect(feedHeader.getByRole('link', { name: 'Export feed' })).toHaveCount(0);
  const feedControls = page.locator('.feed-controls');
  await expect(feedControls.getByRole('link', { name: 'Export feed' })).toHaveCount(0);
  await expect(feedControls.locator('.feed-controls__total')).toContainText(/Total feeds: \d+/);
  await expect(page.getByRole('link', { exact: true, name: 'Select all' })).toBeVisible();
  await expect(page.getByRole('link', { exact: true, name: 'Clear all' })).toBeVisible();
  const bulkActionGeometry = await page.locator('.pill-actions').evaluate((node) => {
    const links = [...node.querySelectorAll('a')];
    if (links.length !== 2) {
      return { count: links.length, sideBySide: false };
    }

    const selectAll = links[0]?.getBoundingClientRect();
    const clearAll = links[1]?.getBoundingClientRect();
    if (selectAll === undefined || clearAll === undefined) {
      return { count: links.length, sideBySide: false };
    }

    return {
      count: links.length,
      sideBySide:
        selectAll.right <= clearAll.left + 1 && Math.abs(selectAll.top - clearAll.top) < 2,
    };
  });
  expect(bulkActionGeometry).toEqual({ count: 2, sideBySide: true });
  await expect(page.getByRole('heading', { name: 'Add Source' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Mute Rules' })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Maintenance' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Score sources' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Run source scan' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Verify restore' })).toHaveCount(0);
  const statusBar = page.locator('footer[aria-label="Status bar"]');
  await expect(statusBar).toBeVisible();
  await expect(statusBar.getByText(/latest run/i)).toBeVisible();
  await expect(statusBar.getByText(/latest AI/i)).toBeVisible();
  await expect(statusBar.getByText(/sources/)).toBeVisible();
  await expect(statusBar.getByText(/results/i)).toBeVisible();
  await expect(statusBar.getByText(/OpenAI API/i)).toBeVisible();
  await expect(statusBar.getByText(/not configured/i)).toBeVisible();
  await expect(statusBar.locator('a[href="/api/health"]')).toHaveCount(0);
  await expect(statusBar.getByText(/v0/)).toHaveCount(0);
  const footerRightAligned = await statusBar.evaluate((footer, tolerance) => {
    const inner = footer.querySelector('.status-bar__inner');
    const lastMetric = footer.querySelector('.status-metric:last-child');
    if (inner === null || lastMetric === null) {
      return false;
    }

    const innerRect = inner.getBoundingClientRect();
    const metricRect = lastMetric.getBoundingClientRect();
    const innerStyles = getComputedStyle(inner);
    const contentRight = innerRect.right - Number.parseFloat(innerStyles.paddingRight);
    return Math.abs(contentRight - metricRect.right) <= tolerance;
  }, STICKY_GEOMETRY_TOLERANCE_PX);
  expect(footerRightAligned).toBe(true);
  const typographyMatchesSidebar = await page.evaluate(() => {
    const category = document.querySelector('.pillar-group__summary');
    const button = document.querySelector('.text-button');
    if (category === null || button === null) {
      return false;
    }

    const categoryStyles = getComputedStyle(category);
    const buttonStyles = getComputedStyle(button);
    const fontFamilies = new Set(
      [...document.querySelectorAll('body, button, input, select, textarea')].map(
        (node) => getComputedStyle(node).fontFamily,
      ),
    );
    return (
      fontFamilies.size === 1 &&
      categoryStyles.fontFamily === buttonStyles.fontFamily &&
      categoryStyles.fontSize === buttonStyles.fontSize &&
      categoryStyles.fontWeight === buttonStyles.fontWeight
    );
  });
  expect(typographyMatchesSidebar).toBe(true);
  await expect(page.getByLabel('Items per page')).toBeVisible();
  await expect(page.getByLabel('Search keyword')).toBeVisible();
  await expect(
    page.locator('.feed-controls').getByRole('button', { name: 'Add keyword' }),
  ).toBeVisible();
  await expect(page.locator('.feed-controls').getByRole('button', { name: 'Apply' })).toHaveCount(
    0,
  );

  await page.getByRole('link', { exact: true, name: 'Settings' }).click();
  await expect(page).toHaveURL(/view=settings/);
  await expect(page.getByRole('heading', { level: 2, name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Automation' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'AI & Sharing' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Source Management' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Filtering' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4, name: 'Add Source' })).toBeVisible();
  await expect(page.getByLabel('API key')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save and test API key' })).toBeVisible();
  await expect(page.getByLabel('Daily refresh time')).toBeVisible();
  await expect(page.getByLabel('Time zone')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save refresh schedule' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run source scan' })).toBeVisible();
  const settingsResponse = await page.request.get('/api/preferences/settings');
  const settingsBody = (await settingsResponse.json()) as {
    settings: { openAiApiKeyConfigured: boolean };
  };
  if (settingsBody.settings.openAiApiKeyConfigured) {
    await expect(page.getByRole('checkbox', { name: 'Keyword fallback' })).not.toBeChecked();
  } else {
    await expect(page.getByRole('checkbox', { name: 'Keyword fallback' })).toBeChecked();
  }
  await expect(page.getByRole('button', { name: 'Save classification' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use automatic fallback' })).toHaveCount(0);
  await expect(page.locator('.help-tooltip[data-tooltip*="Docker worker"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Refresh feeds' })).toHaveCount(0);

  await page.getByRole('link', { exact: true, name: 'Status' }).click();
  await expect(page).toHaveURL(/view=status/);
  await expect(page.getByRole('heading', { level: 2, name: 'Status' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Operations' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4, name: 'Database' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 4, name: 'Sources' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Metrics' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Source Quality' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Source Review' })).toBeVisible();
  await expect(page.getByText('All source records')).toBeVisible();
  await page.getByText('All source records').click();
  await expect(page.getByRole('list', { name: 'All source records' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Test' }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Score sources' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run source scan' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Verify restore' })).toBeVisible();
});

test('health endpoint returns ok with a version', async ({ request }) => {
  const response = await request.get('/api/health');

  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { status: string; version: string; db: string };
  expect(body.status).toBe('ok');
  expect(body.db).toBe('ok');
  expect(typeof body.version).toBe('string');
});

test('feed filters support page size, keyword chips, and pagination', async ({ page, request }) => {
  seedFeedFixtures(25);
  await page.goto(`/?pillars=${FIXTURE_PILLAR},${SECONDARY_FIXTURE_PILLAR}`);

  const controls = page.locator('.feed-controls');
  const filterActionLayout = await controls.evaluate((node) => {
    const controlsRect = node.getBoundingClientRect();
    const keywordEntry = node.querySelector('.keyword-entry');
    const limit = node.querySelector('.feed-controls__limit');
    const limitLabel = limit === null ? null : limit.querySelector('label');
    const add = [...node.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Add keyword',
    );
    const clear = [...node.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Clear keywords',
    );
    if (
      keywordEntry === null ||
      limit === null ||
      limitLabel === null ||
      add === undefined ||
      clear === undefined
    ) {
      return {
        addClearUniform: false,
        clearRight: false,
        labelNoWrap: false,
        limitOnLeftSide: false,
        noWrap: false,
        sameRow: false,
      };
    }

    const keywordRect = keywordEntry.getBoundingClientRect();
    const limitRect = limit.getBoundingClientRect();
    const addRect = add.getBoundingClientRect();
    const clearRect = clear.getBoundingClientRect();
    return {
      addClearUniform:
        Math.abs(addRect.width - clearRect.width) < 1 &&
        Math.abs(addRect.height - clearRect.height) < 1,
      clearRight: limitRect.right <= clearRect.left + 1,
      labelNoWrap: getComputedStyle(limitLabel).whiteSpace === 'nowrap',
      limitOnLeftSide:
        limitRect.left < keywordRect.left && limitRect.left <= controlsRect.left + 20,
      noWrap:
        getComputedStyle(add).whiteSpace === 'nowrap' &&
        getComputedStyle(clear).whiteSpace === 'nowrap',
      sameRow:
        Math.abs(limitRect.top + limitRect.height / 2 - (clearRect.top + clearRect.height / 2)) <
        12,
    };
  });
  expect(filterActionLayout).toEqual({
    addClearUniform: true,
    clearRight: true,
    labelNoWrap: true,
    limitOnLeftSide: true,
    noWrap: true,
    sameRow: true,
  });
  await controls.getByLabel('Items per page').selectOption('10');

  await expect(page).toHaveURL(/limit=10/);
  await expect(page.locator('article')).toHaveCount(10);
  await expect(page.locator('article').first().locator('.item-card__score')).toHaveCount(0);
  await expect(controls.getByRole('button', { name: 'Apply' })).toHaveCount(0);
  await expect(controls.locator('.pagination-summary')).toHaveCount(0);
  const activeLinkColor = await readPlainLinkColor(page);
  const feedButtonGeometry = await page
    .locator('article')
    .first()
    .locator('.feedback-row')
    .evaluate((node, expectedActiveLinkColor) => {
      const controls = [...node.querySelectorAll('a, button')];
      if (controls.length === 0) {
        return {
          controlCount: 0,
          centered: false,
          compact: false,
          colorsMatchActiveLink: false,
          noWrap: false,
          sameHeight: false,
          sameWidth: false,
        };
      }

      const rects = controls
        .map((control) => control.getBoundingClientRect())
        .toSorted((left, right) => left.left - right.left);
      const first = rects[0];
      const last = rects.at(-1);
      if (first === undefined || last === undefined) {
        return {
          controlCount: controls.length,
          centered: false,
          compact: false,
          colorsMatchActiveLink: false,
          noWrap: false,
          sameHeight: false,
          sameWidth: false,
        };
      }

      const rowRect = node.getBoundingClientRect();
      const groupCenter = first.left + (last.right - first.left) / 2;
      const rowCenter = rowRect.left + rowRect.width / 2;
      return {
        controlCount: controls.length,
        centered: Math.abs(groupCenter - rowCenter) < 1,
        compact: first.width < rowRect.width / 2,
        colorsMatchActiveLink: controls.every(
          (control) => getComputedStyle(control).color === expectedActiveLinkColor,
        ),
        noWrap: controls.every((control) => getComputedStyle(control).whiteSpace === 'nowrap'),
        sameHeight: rects.every((rect) => Math.abs(rect.height - first.height) < 1),
        sameWidth: rects.every((rect) => Math.abs(rect.width - first.width) < 1),
      };
    }, activeLinkColor);
  expect(feedButtonGeometry.compact).toBe(true);
  expect(feedButtonGeometry.controlCount).toBeGreaterThan(1);
  expect(feedButtonGeometry.centered).toBe(true);
  expect(feedButtonGeometry.colorsMatchActiveLink).toBe(true);
  expect(feedButtonGeometry.noWrap).toBe(true);
  expect(feedButtonGeometry.sameHeight).toBe(true);
  expect(feedButtonGeometry.sameWidth).toBe(true);
  const moreLikeThisButton = page.getByRole('button', { name: 'More like this' }).first();
  const lessLikeThisButton = page.getByRole('button', { name: 'Less like this' }).first();
  await expect(moreLikeThisButton.locator('svg')).toHaveCount(1);
  await expect(lessLikeThisButton.locator('svg')).toHaveCount(1);
  const areaChipStyles = await page
    .locator('article')
    .first()
    .locator('.keyword--area')
    .evaluateAll((chips) =>
      chips.map((chip) => {
        const styles = getComputedStyle(chip);
        return {
          borderColor: styles.borderTopColor,
          className: chip.className,
          color: styles.color,
          text: chip.textContent?.trim() ?? '',
        };
      }),
    );
  expect(areaChipStyles.map((style) => style.text)).toEqual(
    expect.arrayContaining([FIXTURE_PILLAR, SECONDARY_FIXTURE_PILLAR]),
  );
  expect(new Set(areaChipStyles.map((style) => style.className)).size).toBeGreaterThan(1);
  expect(new Set(areaChipStyles.map((style) => style.color)).size).toBeGreaterThan(1);
  expect(areaChipStyles.every((style) => style.borderColor === style.color)).toBe(true);

  await controls.getByLabel('Search keyword').fill('needle');
  await controls.getByRole('button', { name: 'Add keyword' }).click();

  await expect(controls.locator('.keyword-entry').getByText('needle')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Remove needle keyword' })).toBeVisible();
  await expect(page.locator('article')).toHaveCount(10);
  await expect(page.locator('.feed-footer-pagination .pagination-summary')).toContainText(
    /results 1-10 of 25/,
  );
  await expect(controls.locator('.feed-controls__total')).toContainText('Total feeds: 25');
  const exportCard = page.locator('article').filter({ hasText: 'E2E page fixture needle 0' });
  const exportHref = await exportCard.getByRole('link', { name: 'Export' }).getAttribute('href');
  expect(exportHref).toContain('/api/feed/export');
  expect(exportHref).toContain('itemId=e2e-page-');
  const exportResponse = await request.get(exportHref ?? '');
  expect(exportResponse.ok()).toBeTruthy();
  expect(exportResponse.headers()['content-disposition']).toContain(
    'research-feeds-e2e-page-fixture',
  );
  const exportedItem = await exportResponse.text();
  expect(exportedItem).toContain('E2E page fixture needle 0');
  expect(exportedItem).toContain('https://example.com/e2e-page-item-');
  expect(exportedItem).not.toContain('E2E page fixture needle 24');
  expect(exportedItem).not.toContain('/api/ai/summarize/export');
  const actionRects = await controls.evaluate((node) => {
    const add = [...node.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Add keyword',
    );
    const filterRow = node.querySelector('.feed-controls__filter-row');
    if (add === undefined || filterRow === null) {
      return { addAboveFilterRow: false };
    }

    return {
      addAboveFilterRow:
        add.getBoundingClientRect().bottom <= filterRow.getBoundingClientRect().top,
    };
  });
  expect(actionRects.addAboveFilterRow).toBe(true);

  const firstPageTitles = await page.locator('article h3').allTextContents();
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('.feed-footer-pagination .pagination-summary')).toContainText(
    /results 11-20 of 25/,
  );
  const secondPageTitles = await page.locator('article h3').allTextContents();
  expect(firstPageTitles.some((title) => secondPageTitles.includes(title))).toBe(false);

  await page.evaluate(() => window.scrollTo(0, 500));
  const stickyTop = await page.locator('.feed-sticky').evaluate((node) => {
    return Math.round(node.getBoundingClientRect().top);
  });
  expect(stickyTop).toBe(0);

  await page.getByRole('button', { name: 'Remove needle keyword' }).click();
  await expect(page.getByRole('button', { name: 'Remove needle keyword' })).toHaveCount(0);
});

test('saved view supports the feed filters and pagination', async ({ page }) => {
  const fixture = seedSavedFixtures(25);
  await page.goto(`/?view=saved&pillars=${FIXTURE_PILLAR}`);

  const controls = page.locator('.feed-controls');
  await expect(page.getByRole('heading', { level: 2, name: 'Saved For Later' })).toBeVisible();
  await expect(controls.getByLabel('Items per page')).toBeVisible();
  await expect(controls.getByLabel('Search keyword')).toBeVisible();
  await controls.getByLabel('Items per page').selectOption('10');

  await expect(page).toHaveURL(/view=saved/);
  await expect(page).toHaveURL(/limit=10/);
  await expect(page.locator('article')).toHaveCount(10);

  await controls.getByLabel('Search keyword').fill(fixture.keyword);
  await controls.getByRole('button', { name: 'Add keyword' }).click();

  await expect(page).toHaveURL(/view=saved/);
  await expect(page).toHaveURL(new RegExp(`keywords=${fixture.keyword}`));
  await expect(page.locator('article')).toHaveCount(10);
  await expect(page.getByRole('navigation', { name: 'Saved pagination' })).toBeVisible();
  await expect(page.locator('.feed-footer-pagination .pagination-summary')).toContainText(
    /results 1-10 of 25/,
  );
  const firstPageTitles = await page.locator('article h3').allTextContents();
  await page.getByRole('link', { name: 'Next' }).click();
  await expect(page).toHaveURL(/view=saved/);
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator('.feed-footer-pagination .pagination-summary')).toContainText(
    /results 11-20 of 25/,
  );
  const secondPageTitles = await page.locator('article h3').allTextContents();
  expect(firstPageTitles.some((title) => secondPageTitles.includes(title))).toBe(false);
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
  await expect(page.getByRole('status')).toContainText(/Source success/);
  const response = await page.request.get('/api/sources');
  const body = (await response.json()) as { sources: readonly { name: string }[] };
  expect(body.sources.map((source) => source.name)).toContain(sourceName);
});

test('owner can choose the daily refresh time and time zone', async ({ page }) => {
  await page.goto('/?view=settings');

  await page.getByLabel('Daily refresh time').fill('21:30');
  await page.getByLabel('Time zone').selectOption('America/New_York');
  await page.getByRole('button', { name: 'Save refresh schedule' }).click();

  await expect(page).toHaveURL(/prefs=success/);
  await expect(page).toHaveURL(/view=settings/);

  const response = await page.request.get('/api/preferences/settings');
  const body = (await response.json()) as {
    settings: { dailyRefreshTime: string; dailyRefreshTimeZone: string };
  };
  expect(body.settings.dailyRefreshTime).toBe('21:30');
  expect(body.settings.dailyRefreshTimeZone).toBe('America/New_York');
});

test('toast redirects preserve the current scroll position', async ({ page }) => {
  await page.goto('/?view=settings');
  await page.evaluate(() => window.scrollTo(0, 850));
  const scrollBeforeSubmit = await page.evaluate(() => window.scrollY);
  expect(scrollBeforeSubmit).toBeGreaterThan(0);

  await page
    .locator('form[action="/api/preferences/settings"]')
    .first()
    .evaluate((form) => {
      (form as HTMLFormElement).requestSubmit();
    });

  await expect(page).toHaveURL(/prefs=success/);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(scrollBeforeSubmit - 80);
});

test('keyword fallback checkbox saves without duplicate action buttons', async ({ page }) => {
  clearStoredOpenAiApiKey();
  resetKeywordPillarFallbackToAutomatic();
  await page.goto('/?view=settings');

  const checkbox = page.getByRole('checkbox', { name: 'Keyword fallback' });
  await expect(checkbox).toBeChecked();
  await expect(page.getByRole('button', { name: 'Save classification' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Use automatic fallback' })).toHaveCount(0);

  await checkbox.uncheck();

  await expect(page).toHaveURL(/prefs=success/);
  const response = await page.request.get('/api/preferences/settings');
  const body = (await response.json()) as {
    settings: { keywordPillarFallbackEnabled: boolean; keywordPillarFallbackMode: string };
  };
  expect(body.settings.keywordPillarFallbackEnabled).toBe(false);
  expect(body.settings.keywordPillarFallbackMode).toBe('manual');
});

test('pillar checkboxes update the selected feed scope', async ({ page }) => {
  await page.goto('/');

  const engineeringSummary = page.getByText('Engineering & Applied Science');
  const artificialIntelligence = page.getByRole('checkbox', {
    name: 'Artificial Intelligence',
  });
  const robotics = page.getByRole('checkbox', { name: 'Robotics, Automation & Control' });

  await expect(artificialIntelligence).toBeChecked();
  await expect(robotics).not.toBeChecked();

  await robotics.check();
  await expect(page).toHaveURL(/pillars=.*robotics-automation/);
  await expect(page.getByText('Showing 9 areas of interest')).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: 'Robotics, Automation & Control' }),
  ).toBeChecked();

  await page.getByRole('link', { exact: true, name: 'Select all' }).click();
  await expect(page.getByText('Showing 35 areas of interest')).toBeVisible();
  await expect(
    page.getByRole('checkbox', { name: 'Robotics, Automation & Control' }),
  ).toBeChecked();

  await page.getByRole('link', { exact: true, name: 'Clear all' }).click();
  await expect(page).toHaveURL(/pillars=none/);
  await expect(page.getByText('Showing 0 areas of interest')).toBeVisible();
  await engineeringSummary.click();
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).not.toBeChecked();

  await page.goto('/');
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).toBeChecked();
  await page.getByRole('checkbox', { name: 'Robotics, Automation & Control' }).check();
  await page.getByRole('checkbox', { name: 'Artificial Intelligence' }).uncheck();
  await expect
    .poll(() => new URL(page.url()).searchParams.get('pillars') ?? '')
    .not.toContain('artificial-intelligence');
  await expect(page.getByRole('checkbox', { name: 'Artificial Intelligence' })).not.toBeChecked();

  await engineeringSummary.click();
  await expect(
    page.getByRole('checkbox', { name: 'Robotics, Automation & Control' }),
  ).not.toBeVisible();
});

test('save moves fixture items without leaving the feed', async ({ page }) => {
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);
  const feedUrl = page.url();
  const visibleSavedCount = async () => {
    const tabText = await page.getByRole('link', { name: /Saved For Later/ }).innerText();
    const count = tabText.match(/\d+/)?.[0] ?? '0';
    return Number.parseInt(count, 10);
  };
  const initialSavedCount = await visibleSavedCount();

  let card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(feedUrl);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);
  await expect.poll(visibleSavedCount).toBe(initialSavedCount + 1);

  await page.getByRole('link', { name: /Saved For Later/ }).click();
  await expect(page).toHaveURL(/view=saved/);
  await expect(page.getByRole('heading', { level: 2, name: 'Saved For Later' })).toBeVisible();
  card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Unsave' }).click();
  await expect(page).toHaveURL(/feedback=unsave/);
  await expect(page.locator('article').filter({ hasText: fixture.title })).toHaveCount(0);
  await expect.poll(visibleSavedCount).toBe(initialSavedCount);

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
  await expect(card.getByRole('button', { name: 'Share' })).toHaveCount(0);
});

test('AI summary button is visible after the API key test succeeds', async ({ page }) => {
  expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
  expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
  const fixture = seedFeedbackFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  const card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: 'AI summary' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Share' })).toBeVisible();
});

test('AI summary button is disabled when an item already has a summary', async ({ page }) => {
  expect(saveOpenAiApiKey('sk-test-valid-local-key-123456').status).toBe('success');
  expect(recordOpenAiApiKeyTestResult('success', null).status).toBe('success');
  const fixture = seedSummarizedFixture();
  await page.goto(`/?pillars=${FIXTURE_PILLAR}`);

  const card = page.locator('article').filter({ hasText: fixture.title }).first();
  await expect(card).toContainText('Cached summary for disabled button fixture.');
  await expect(card.getByRole('button', { name: 'AI summary' })).toBeDisabled();
  await expect(card.getByRole('button', { name: 'Share' })).toBeEnabled();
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
  await expect(savedCard.getByRole('button', { name: 'Share' })).toBeVisible();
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
    const shellTouchesViewport = await page.evaluate(() => {
      const pageShell = document.querySelector('.page');
      if (pageShell === null) {
        return false;
      }

      const rect = pageShell.getBoundingClientRect();
      return rect.left <= 1 && rect.right >= window.innerWidth - 1;
    });
    expect(shellTouchesViewport).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 500));
    await page.waitForFunction((tolerance) => {
      const sidebar = document.querySelector('.panel--filters');
      const footer = document.querySelector('footer[aria-label="Status bar"]');
      if (sidebar === null || footer === null || window.innerWidth <= 780) {
        return true;
      }

      const sidebarRect = sidebar.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      return Math.abs(sidebarRect.bottom - footerRect.top) <= tolerance;
    }, STICKY_GEOMETRY_TOLERANCE_PX);
    const stickySidebarGeometry = await page.evaluate((tolerance) => {
      window.scrollTo(0, 500);
      const sidebar = document.querySelector('.panel--filters');
      const feedSticky = document.querySelector('.feed-sticky');
      const footer = document.querySelector('footer[aria-label="Status bar"]');
      if (sidebar === null || feedSticky === null || footer === null || window.innerWidth <= 780) {
        return { topAligned: true, tallEnough: true, clearsFooter: true, bottomPinned: true };
      }

      const sidebarRect = sidebar.getBoundingClientRect();
      const stickyRect = feedSticky.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      return {
        topAligned: Math.abs(sidebarRect.top - stickyRect.top) <= tolerance,
        tallEnough: sidebarRect.height > window.innerHeight * 0.72,
        clearsFooter: sidebarRect.bottom <= footerRect.top + tolerance,
        bottomPinned: Math.abs(sidebarRect.bottom - footerRect.top) <= tolerance,
      };
    }, STICKY_GEOMETRY_TOLERANCE_PX);
    expect(stickySidebarGeometry.topAligned).toBe(true);
    expect(stickySidebarGeometry.tallEnough).toBe(true);
    expect(stickySidebarGeometry.clearsFooter).toBe(true);
    expect(stickySidebarGeometry.bottomPinned).toBe(true);
    const sidebarScrollClipping = await page.evaluate((tolerance) => {
      const sidebar = document.querySelector('.panel--filters');
      const scroll = document.querySelector('.panel--filters__scroll');
      if (sidebar === null || scroll === null) {
        return {
          innerInside: false,
          innerScrolls: false,
          outerClips: false,
          radiusMatches: false,
        };
      }

      const sidebarStyles = getComputedStyle(sidebar);
      const scrollStyles = getComputedStyle(scroll);
      const sidebarRect = sidebar.getBoundingClientRect();
      const scrollRect = scroll.getBoundingClientRect();
      return {
        innerInside:
          scrollRect.right <= sidebarRect.right + tolerance &&
          scrollRect.bottom <= sidebarRect.bottom + tolerance,
        innerScrolls: scrollStyles.overflowY === 'auto',
        outerClips: sidebarStyles.overflowY === 'hidden',
        radiusMatches:
          sidebarStyles.borderTopRightRadius === scrollStyles.borderTopRightRadius &&
          sidebarStyles.borderBottomRightRadius === scrollStyles.borderBottomRightRadius,
      };
    }, STICKY_GEOMETRY_TOLERANCE_PX);
    expect(sidebarScrollClipping).toEqual({
      innerInside: true,
      innerScrolls: true,
      outerClips: true,
      radiusMatches: true,
    });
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
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForFunction((tolerance) => {
      const sidebar = document.querySelector('.panel--filters');
      const footer = document.querySelector('footer[aria-label="Status bar"]');
      if (sidebar === null || footer === null || window.innerWidth <= 780) {
        return true;
      }

      const sidebarRect = sidebar.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      return Math.abs(sidebarRect.bottom - footerRect.top) <= tolerance;
    }, STICKY_GEOMETRY_TOLERANCE_PX);
    const sidebarClearsFooter = await page.evaluate((tolerance) => {
      const sidebar = document.querySelector('.panel--filters');
      const footer = document.querySelector('footer[aria-label="Status bar"]');
      if (sidebar === null || footer === null || window.innerWidth <= 780) {
        return true;
      }

      const gap = footer.getBoundingClientRect().top - sidebar.getBoundingClientRect().bottom;
      return Math.abs(gap) <= tolerance;
    }, STICKY_GEOMETRY_TOLERANCE_PX);
    expect(sidebarClearsFooter).toBe(true);
    await page.screenshot({
      path: `test-results/dashboard-${viewport.width}.png`,
      fullPage: true,
    });
  }
});
