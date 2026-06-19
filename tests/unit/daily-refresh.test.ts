import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DAILY_REFRESH_TIME_ZONE,
  dailyRefreshCronExpression,
  isSupportedTimeZone,
  normalizeDailyRefreshTime,
  normalizeDailyRefreshTimeZone,
  supportedRefreshTimeZones,
} from '@/lib/scheduler/daily-refresh';

describe('daily refresh schedule helpers', () => {
  it('normalizes valid 24-hour times', () => {
    expect(normalizeDailyRefreshTime('06:00')).toBe('06:00');
    expect(normalizeDailyRefreshTime(' 21:30 ')).toBe('21:30');
  });

  it('rejects invalid times', () => {
    expect(normalizeDailyRefreshTime('6:00')).toBeNull();
    expect(normalizeDailyRefreshTime('24:00')).toBeNull();
    expect(normalizeDailyRefreshTime('12:60')).toBeNull();
  });

  it('builds a daily cron expression from time', () => {
    expect(dailyRefreshCronExpression('06:00')).toBe('0 6 * * *');
    expect(dailyRefreshCronExpression('21:30')).toBe('30 21 * * *');
  });

  it('rejects invalid cron inputs', () => {
    expect(() => dailyRefreshCronExpression('25:00')).toThrow(
      'Daily refresh time must use HH:MM 24-hour format.',
    );
  });

  it('normalizes supported time zones', () => {
    expect(isSupportedTimeZone('UTC')).toBe(true);
    expect(normalizeDailyRefreshTimeZone(' America/New_York ')).toBe('America/New_York');
    expect(normalizeDailyRefreshTimeZone('Local/Moon')).toBeNull();
  });

  it('includes pinned zones in selectable options', () => {
    const zones = supportedRefreshTimeZones();

    expect(zones).toContain('UTC');
    expect(zones).toContain(DEFAULT_DAILY_REFRESH_TIME_ZONE);
  });
});
