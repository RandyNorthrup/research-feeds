import { expect, test } from '@playwright/test';

const LIVE_E2E_ENABLED =
  process.env.LIVE_E2E === 'true' &&
  process.env.AI_UI_ENABLED === 'true' &&
  Boolean(process.env.OPENAI_API_KEY);
const MIN_LIVE_ITEMS = 1;
const LIVE_TEST_TIMEOUT_MS = 120_000;
const LIVE_REQUEST_TIMEOUT_MS = 90_000;

test.skip(
  !LIVE_E2E_ENABLED,
  'Live AI e2e requires LIVE_E2E=true, AI_UI_ENABLED=true, and OPENAI_API_KEY.',
);
test.setTimeout(LIVE_TEST_TIMEOUT_MS);

test('retrieves public feed results and curates them with OpenAI', async ({ page, request }) => {
  const ingestResponse = await request.get('/api/ingest', { timeout: LIVE_REQUEST_TIMEOUT_MS });
  expect(ingestResponse.ok()).toBeTruthy();
  const ingestBody = (await ingestResponse.json()) as {
    itemsFound: number;
    sourcesSucceeded: number;
  };
  expect(ingestBody.sourcesSucceeded).toBeGreaterThan(0);
  expect(ingestBody.itemsFound).toBeGreaterThanOrEqual(MIN_LIVE_ITEMS);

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

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 2, name: 'Curated Feed' })).toBeVisible();
  await expect(page.getByLabel('Daily brief')).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: 'Story Clusters' })).toBeVisible();
  await expect(page.locator('.item-card').first()).toBeVisible();
  await expect(page.getByText(/Why shown:/).first()).toBeVisible();
});
