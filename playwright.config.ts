import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

/** Default e2e port; keeps Playwright isolated from the local Docker app on 3000. */
const DEFAULT_PORT = 3100;
/** Max time to wait for the production server to come up before e2e. */
const WEB_SERVER_TIMEOUT_MS = 120_000;
/** Retries only in CI, where flakiness is more tolerable than red builds. */
const CI_RETRIES = 2;
/** E2E tests share one SQLite runtime DB, so workers must not race state changes. */
const E2E_WORKERS = 1;
/** E2E owns the server so its injected database and backup paths are honored. */
const REUSE_EXISTING_SERVER = false;

const port = Number(process.env.PORT ?? String(DEFAULT_PORT));
const baseURL = `http://127.0.0.1:${port}`;
const isCI = process.env.CI === 'true' || process.env.CI === '1';
const defaultDatabasePath = path.resolve('test-results/e2e-runtime/research-feeds.db');
const defaultBackupDir = path.resolve('test-results/e2e-runtime/backups');
const webServerEnv = {
  ...process.env,
  PORT: String(port),
  DATABASE_PATH: process.env.DATABASE_PATH ?? defaultDatabasePath,
  BACKUP_DIR: process.env.BACKUP_DIR ?? defaultBackupDir,
};

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: E2E_WORKERS,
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
    env: webServerEnv,
    timeout: WEB_SERVER_TIMEOUT_MS,
    reuseExistingServer: REUSE_EXISTING_SERVER,
  },
});
