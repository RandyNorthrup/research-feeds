import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { chromium } from '@playwright/test';
import lighthouse from 'lighthouse';

const PORT = 3050;
const CHROME_DEBUG_PORT = 9223;
const HEALTH_TIMEOUT_MS = 120_000;
const HEALTH_POLL_MS = 1_000;
const SERVER_READY = 200;
const EXIT_FAILURE = 1;
const LIGHTHOUSE_MIN_SCORES = {
  performance: 0.9,
  accessibility: 0.95,
  'best-practices': 0.95,
};

function wait(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForHealth(url) {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.status === SERVER_READY) {
        return;
      }
    } catch {
      await wait(HEALTH_POLL_MS);
    }
  }

  throw new Error(`Server did not become healthy at ${url}.`);
}

const root = process.cwd();
const resultDir = path.join(root, 'test-results', 'lighthouse');
const databaseDir = path.join(resultDir, 'runtime');
const outputPath = path.join(resultDir, 'report.json');
rmSync(databaseDir, { recursive: true, force: true });
mkdirSync(databaseDir, { recursive: true });

const server = spawn(process.execPath, ['scripts/serve-standalone.mjs'], {
  cwd: root,
  env: {
    ...process.env,
    PORT: String(PORT),
    DATABASE_PATH: path.join(databaseDir, 'in-the-know.db'),
    BACKUP_DIR: path.join(databaseDir, 'backups'),
    AI_CURATION_ENABLED: 'false',
  },
  stdio: 'inherit',
});
let browser = null;

try {
  await waitForHealth(`http://127.0.0.1:${PORT}/api/health`);
  browser = await chromium.launch({
    headless: true,
    args: [`--remote-debugging-port=${CHROME_DEBUG_PORT}`, '--no-sandbox', '--disable-gpu'],
  });
  const result = await lighthouse(`http://127.0.0.1:${PORT}/`, {
    logLevel: 'error',
    output: 'json',
    onlyCategories: Object.keys(LIGHTHOUSE_MIN_SCORES),
    port: CHROME_DEBUG_PORT,
  });
  if (result === undefined) {
    throw new Error('Lighthouse did not return a report.');
  }

  writeFileSync(outputPath, Array.isArray(result.report) ? result.report[0] : result.report);
  const categories = result.lhr.categories;
  for (const [category, minimum] of Object.entries(LIGHTHOUSE_MIN_SCORES)) {
    const score = categories[category].score;
    console.log(`${category}: ${Math.round(score * 100)} (target ${Math.round(minimum * 100)})`);
    if (score < minimum) {
      process.exit(EXIT_FAILURE);
    }
  }
} finally {
  await browser?.close();
  server.kill();
}
