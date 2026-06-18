import cron from 'node-cron';

const DEFAULT_CRON = '0 * * * *';
const DEFAULT_PORT = '3000';
const STARTUP_DELAY_MS = 5_000;
const REQUEST_TIMEOUT_MS = 120_000;

const cronExpression = process.env.INGEST_CRON || DEFAULT_CRON;
const port = process.env.PORT || DEFAULT_PORT;
const ingestUrl = `http://127.0.0.1:${port}/api/ingest`;

async function runIngestion() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(ingestUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) {
      console.error(
        JSON.stringify({ level: 'error', event: 'worker.ingest.failed', status: response.status }),
      );
      return;
    }

    const summary = await response.json();
    console.log(JSON.stringify({ level: 'info', event: 'worker.ingest.complete', summary }));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown ingestion worker error';
    console.error(JSON.stringify({ level: 'error', event: 'worker.ingest.error', message }));
  } finally {
    clearTimeout(timeout);
  }
}

console.log(JSON.stringify({ level: 'info', event: 'worker.started', cron: cronExpression }));
setTimeout(() => {
  void runIngestion();
}, STARTUP_DELAY_MS);

cron.schedule(cronExpression, () => {
  void runIngestion();
});
