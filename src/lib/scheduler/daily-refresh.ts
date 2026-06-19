export const DEFAULT_DAILY_REFRESH_TIME = '06:00';
export const DEFAULT_DAILY_REFRESH_TIME_ZONE = 'America/Los_Angeles';

const DAILY_REFRESH_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const CRON_FIELD_RADIX = 10;
const PINNED_TIME_ZONES = ['UTC', DEFAULT_DAILY_REFRESH_TIME_ZONE] as const;

export function normalizeDailyRefreshTime(value: string): string | null {
  const normalized = value.trim();
  return DAILY_REFRESH_TIME_PATTERN.test(normalized) ? normalized : null;
}

export function isValidDailyRefreshTime(value: string): boolean {
  return normalizeDailyRefreshTime(value) !== null;
}

export function isSupportedTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

export function normalizeDailyRefreshTimeZone(value: string): string | null {
  const normalized = value.trim();
  return normalized.length > 0 && isSupportedTimeZone(normalized) ? normalized : null;
}

export function dailyRefreshCronExpression(time: string): string {
  const normalized = normalizeDailyRefreshTime(time);
  if (normalized === null) {
    throw new Error('Daily refresh time must use HH:MM 24-hour format.');
  }

  const [hour, minute] = normalized
    .split(':')
    .map((part) => Number.parseInt(part, CRON_FIELD_RADIX));
  return `${minute} ${hour} * * *`;
}

export function supportedRefreshTimeZones(): readonly string[] {
  const runtimeZones =
    typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return Array.from(new Set([...PINNED_TIME_ZONES, ...runtimeZones]));
}
