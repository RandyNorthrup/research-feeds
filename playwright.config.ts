import { defineConfig, devices } from '@playwright/test';

/** Default dashboard port; overridable via PORT to mirror the runtime. */
const DEFAULT_PORT = 3000;
/** Max time to wait for the production server to come up before e2e. */
const WEB_SERVER_TIMEOUT_MS = 120_000;
/** Retries only in CI, where flakiness is more tolerable than red builds. */
const CI_RETRIES = 2;

const port = Number(process.env.PORT ?? String(DEFAULT_PORT));
const baseURL = `http://127.0.0.1:${port}`;
const isCI = process.env.CI === 'true' || process.env.CI === '1';

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? CI_RETRIES : 0,
  reporter: isCI ? 'github' : 'list',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // e2e runs against the production server; `npm run build` must precede it
    // (the `quality:ci` script enforces that order).
    command: 'npm run start',
    url: baseURL,
    timeout: WEB_SERVER_TIMEOUT_MS,
    reuseExistingServer: !isCI,
  },
});
