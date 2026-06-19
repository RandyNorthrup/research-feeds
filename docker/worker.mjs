import cron from 'node-cron';

const DEFAULT_DAILY_REFRESH_TIME = '06:00';
const DEFAULT_DAILY_REFRESH_TIME_ZONE = 'America/Los_Angeles';
const DEFAULT_SOURCE_SCAN_DAY = 'sunday';
const DEFAULT_SOURCE_SCAN_TIME = '07:00';
const DEFAULT_PORT = '3000';
const DAILY_REFRESH_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SOURCE_SCAN_DAYS = new Map([
  ['sunday', 0],
  ['monday', 1],
  ['tuesday', 2],
  ['wednesday', 3],
  ['thursday', 4],
  ['friday', 5],
  ['saturday', 6],
]);
const CRON_FIELD_RADIX = 10;
const STARTUP_DELAY_MS = 5_000;
const INGEST_REQUEST_TIMEOUT_MS = 120_000;
const SOURCE_SCAN_REQUEST_TIMEOUT_MS = 300_000;
const SETTINGS_POLL_MS = 60_000;
const SETTINGS_REQUEST_TIMEOUT_MS = 15_000;
const SCHEDULED_TASK_NAME = 'daily-feed-refresh';
const SOURCE_SCAN_TASK_NAME = 'weekly-source-scan';
const TIME_ZONE_TEST_LOCALE = 'en-US';

const port = process.env.PORT || DEFAULT_PORT;
const ingestUrl = `http://127.0.0.1:${port}/api/ingest`;
const settingsUrl = `http://127.0.0.1:${port}/api/preferences/settings`;
const sourceScanUrl = `http://127.0.0.1:${port}/api/sources/scan`;

let scheduledTask;
let sourceScanTask;
let activeScheduleKey = '';
let activeSourceScanKey = '';

function normalizeDailyRefreshTime(value) {
  const normalized = value.trim();
  return DAILY_REFRESH_TIME_PATTERN.test(normalized) ? normalized : null;
}

function normalizeDailyRefreshTimeZone(value) {
  const normalized = value.trim();
  if (normalized.length === 0) {
    return null;
  }

  try {
    new Intl.DateTimeFormat(TIME_ZONE_TEST_LOCALE, { timeZone: normalized }).format(new Date());
    return normalized;
  } catch {
    return null;
  }
}

function dailyRefreshCronExpression(time) {
  const normalized = normalizeDailyRefreshTime(time);
  if (normalized === null) {
    throw new Error('Daily refresh time must use HH:MM 24-hour format.');
  }

  const [hour, minute] = normalized
    .split(':')
    .map((part) => Number.parseInt(part, CRON_FIELD_RADIX));
  return `${minute} ${hour} * * *`;
}

function sourceScanCronExpression(day, time) {
  const normalized = normalizeDailyRefreshTime(time);
  const dayNumber = SOURCE_SCAN_DAYS.get(day.trim().toLowerCase());
  if (normalized === null) {
    throw new Error('SOURCE_SCAN_TIME must use HH:MM 24-hour format.');
  }
  if (dayNumber === undefined) {
    throw new Error('SOURCE_SCAN_DAY must be a weekday name.');
  }

  const [hour, minute] = normalized
    .split(':')
    .map((part) => Number.parseInt(part, CRON_FIELD_RADIX));
  return `${minute} ${hour} * * ${dayNumber}`;
}

function envSchedule() {
  const time = normalizeDailyRefreshTime(
    process.env.DAILY_REFRESH_TIME || DEFAULT_DAILY_REFRESH_TIME,
  );
  if (time === null) {
    throw new Error('DAILY_REFRESH_TIME must use HH:MM 24-hour format.');
  }

  const timeZone = normalizeDailyRefreshTimeZone(
    process.env.DAILY_REFRESH_TIME_ZONE || DEFAULT_DAILY_REFRESH_TIME_ZONE,
  );
  if (timeZone === null) {
    throw new Error('DAILY_REFRESH_TIME_ZONE must be a supported IANA time zone.');
  }

  return { time, timeZone };
}

function envSourceScanSchedule() {
  const time = normalizeDailyRefreshTime(process.env.SOURCE_SCAN_TIME || DEFAULT_SOURCE_SCAN_TIME);
  if (time === null) {
    throw new Error('SOURCE_SCAN_TIME must use HH:MM 24-hour format.');
  }

  const day = (process.env.SOURCE_SCAN_DAY || DEFAULT_SOURCE_SCAN_DAY).trim().toLowerCase();
  if (!SOURCE_SCAN_DAYS.has(day)) {
    throw new Error('SOURCE_SCAN_DAY must be a weekday name.');
  }

  const timeZone = normalizeDailyRefreshTimeZone(
    process.env.SOURCE_SCAN_TIME_ZONE ||
      process.env.DAILY_REFRESH_TIME_ZONE ||
      DEFAULT_DAILY_REFRESH_TIME_ZONE,
  );
  if (timeZone === null) {
    throw new Error('SOURCE_SCAN_TIME_ZONE must be a supported IANA time zone.');
  }

  return { day, time, timeZone };
}

function log(level, event, payload = {}) {
  const target = level === 'error' ? console.error : console.log;
  target(JSON.stringify({ level, event, ...payload }));
}

let fallbackSchedule;
let sourceScanSchedule;
try {
  fallbackSchedule = envSchedule();
  sourceScanSchedule = envSourceScanSchedule();
} catch (error) {
  const message = error instanceof Error ? error.message : 'Invalid worker schedule env.';
  log('error', 'worker.schedule.env_invalid', { message });
  process.exit(1);
}

async function runIngestion(trigger) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), INGEST_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(ingestUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      log('error', 'worker.ingest.failed', { status: response.status, trigger });
      return;
    }

    const summary = await response.json();
    log('info', 'worker.ingest.complete', { summary, trigger });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown ingestion worker error';
    log('error', 'worker.ingest.error', { message, trigger });
  } finally {
    clearTimeout(timeout);
  }
}

async function runSourceScan(trigger) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SOURCE_SCAN_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(sourceScanUrl, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!response.ok) {
      log('error', 'worker.source_scan.failed', { status: response.status, trigger });
      return;
    }

    const summary = await response.json();
    log('info', 'worker.source_scan.complete', { summary, trigger });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown source scan worker error';
    log('error', 'worker.source_scan.error', { message, trigger });
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchRefreshSchedule() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SETTINGS_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(settingsUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!response.ok) {
      log('warn', 'worker.settings.failed', { status: response.status });
      return fallbackSchedule;
    }

    const body = await response.json();
    const settings = body.settings;
    const time =
      typeof settings?.dailyRefreshTime === 'string'
        ? normalizeDailyRefreshTime(settings.dailyRefreshTime)
        : null;
    const timeZone =
      typeof settings?.dailyRefreshTimeZone === 'string'
        ? normalizeDailyRefreshTimeZone(settings.dailyRefreshTimeZone)
        : null;

    if (time === null || timeZone === null) {
      log('warn', 'worker.settings.invalid_schedule');
      return fallbackSchedule;
    }

    return { time, timeZone };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown settings fetch error';
    log('warn', 'worker.settings.error', { message });
    return fallbackSchedule;
  } finally {
    clearTimeout(timeout);
  }
}

function applyRefreshSchedule(schedule, reason) {
  const cronExpression = dailyRefreshCronExpression(schedule.time);
  if (!cron.validate(cronExpression)) {
    throw new Error(`Generated daily refresh cron is invalid: ${cronExpression}`);
  }

  const scheduleKey = `${cronExpression}|${schedule.timeZone}`;
  if (scheduleKey === activeScheduleKey) {
    return;
  }

  scheduledTask?.destroy();
  scheduledTask = cron.schedule(
    cronExpression,
    () => {
      void runIngestion('scheduled');
    },
    {
      name: SCHEDULED_TASK_NAME,
      noOverlap: true,
      timezone: schedule.timeZone,
    },
  );
  activeScheduleKey = scheduleKey;

  log('info', 'worker.schedule.updated', {
    cron: cronExpression,
    nextRun: scheduledTask.getNextRun()?.toISOString() ?? null,
    reason,
    time: schedule.time,
    timeZone: schedule.timeZone,
  });
}

function applySourceScanSchedule(schedule) {
  const cronExpression = sourceScanCronExpression(schedule.day, schedule.time);
  if (!cron.validate(cronExpression)) {
    throw new Error(`Generated weekly source scan cron is invalid: ${cronExpression}`);
  }

  const scheduleKey = `${cronExpression}|${schedule.timeZone}`;
  if (scheduleKey === activeSourceScanKey) {
    return;
  }

  sourceScanTask?.destroy();
  sourceScanTask = cron.schedule(
    cronExpression,
    () => {
      void runSourceScan('scheduled');
    },
    {
      name: SOURCE_SCAN_TASK_NAME,
      noOverlap: true,
      timezone: schedule.timeZone,
    },
  );
  activeSourceScanKey = scheduleKey;

  log('info', 'worker.source_scan.schedule.updated', {
    cron: cronExpression,
    nextRun: sourceScanTask.getNextRun()?.toISOString() ?? null,
    day: schedule.day,
    time: schedule.time,
    timeZone: schedule.timeZone,
  });
}

async function refreshSchedule(reason) {
  const schedule = await fetchRefreshSchedule();
  applyRefreshSchedule(schedule, reason);
}

function refreshScheduleSafely(reason) {
  void refreshSchedule(reason).catch((error) => {
    const message = error instanceof Error ? error.message : 'Unknown schedule refresh error';
    log('error', 'worker.schedule.error', { message, reason });
  });
}

log('info', 'worker.started', {
  defaultTime: fallbackSchedule.time,
  defaultTimeZone: fallbackSchedule.timeZone,
  sourceScanDay: sourceScanSchedule.day,
  sourceScanTime: sourceScanSchedule.time,
  sourceScanTimeZone: sourceScanSchedule.timeZone,
});
applyRefreshSchedule(fallbackSchedule, 'startup-default');
applySourceScanSchedule(sourceScanSchedule);

setTimeout(() => {
  refreshScheduleSafely('startup');
  void runIngestion('startup');
}, STARTUP_DELAY_MS);

setInterval(() => {
  refreshScheduleSafely('poll');
}, SETTINGS_POLL_MS).unref();
