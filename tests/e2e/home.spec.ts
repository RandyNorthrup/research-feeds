import { expect, test } from '@playwright/test';

test('home page renders the title and pillar categories', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1, name: 'In The Know' })).toBeVisible();

  const categoryHeadings = page.getByRole('heading', { level: 2 });
  await expect(categoryHeadings.first()).toBeVisible();
  expect(await categoryHeadings.count()).toBeGreaterThan(0);
});

test('health endpoint returns ok with a version', async ({ request }) => {
  const response = await request.get('/api/health');

  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as { status: string; version: string };
  expect(body.status).toBe('ok');
  expect(typeof body.version).toBe('string');
});
