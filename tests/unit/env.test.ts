import { describe, expect, it } from 'vitest';

import { EnvValidationError, parseEnv } from '@/lib/config/env';
import {
  DEFAULT_DAILY_REFRESH_TIME,
  DEFAULT_DAILY_REFRESH_TIME_ZONE,
} from '@/lib/scheduler/daily-refresh';

describe('parseEnv', () => {
  it('applies defaults when values are absent', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      DATABASE_PATH: './data/research-feeds.db',
      DAILY_REFRESH_TIME: DEFAULT_DAILY_REFRESH_TIME,
      DAILY_REFRESH_TIME_ZONE: DEFAULT_DAILY_REFRESH_TIME_ZONE,
      RETENTION_DAYS: 30,
      BACKUP_DIR: './backups',
      BACKUP_RETENTION_DAYS: 30,
      OPENAI_API_KEY: undefined,
      OPENAI_MODEL: 'gpt-5.4-mini',
      OPENAI_SUMMARY_MODEL: 'gpt-5.5',
      SOURCE_SCAN_MODEL: 'gpt-5.5',
      SOURCE_SCAN_REASONING_EFFORT: 'high',
      SOURCE_SCAN_DAY: 'sunday',
      SOURCE_SCAN_TIME: '07:00',
      SOURCE_SCAN_TIME_ZONE: DEFAULT_DAILY_REFRESH_TIME_ZONE,
      SOURCE_SCAN_MAX_CANDIDATES: 12,
      AI_MAX_ITEMS_PER_RUN: 12,
      AI_DAILY_ITEM_LIMIT: 100,
      AI_REQUEST_TIMEOUT_MS: 30000,
    });
  });

  it('coerces and accepts valid overrides', () => {
    expect(
      parseEnv({
        NODE_ENV: 'production',
        PORT: '8080',
        LOG_LEVEL: 'debug',
        DATABASE_PATH: './tmp.db',
        DAILY_REFRESH_TIME: '21:30',
        DAILY_REFRESH_TIME_ZONE: 'America/New_York',
        RETENTION_DAYS: '14',
        BACKUP_DIR: './safe-backups',
        BACKUP_RETENTION_DAYS: '90',
        OPENAI_API_KEY: 'sk-test',
        OPENAI_MODEL: 'gpt-test',
        OPENAI_SUMMARY_MODEL: 'gpt-summary-test',
        SOURCE_SCAN_MODEL: 'gpt-5.5',
        SOURCE_SCAN_REASONING_EFFORT: 'xhigh',
        SOURCE_SCAN_DAY: 'MONDAY',
        SOURCE_SCAN_TIME: '08:15',
        SOURCE_SCAN_TIME_ZONE: 'America/Chicago',
        SOURCE_SCAN_MAX_CANDIDATES: '10',
        AI_MAX_ITEMS_PER_RUN: '5',
        AI_DAILY_ITEM_LIMIT: '25',
        AI_REQUEST_TIMEOUT_MS: '5000',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      LOG_LEVEL: 'debug',
      DATABASE_PATH: './tmp.db',
      DAILY_REFRESH_TIME: '21:30',
      DAILY_REFRESH_TIME_ZONE: 'America/New_York',
      RETENTION_DAYS: 14,
      BACKUP_DIR: './safe-backups',
      BACKUP_RETENTION_DAYS: 90,
      OPENAI_API_KEY: 'sk-test',
      OPENAI_MODEL: 'gpt-test',
      OPENAI_SUMMARY_MODEL: 'gpt-summary-test',
      SOURCE_SCAN_MODEL: 'gpt-5.5',
      SOURCE_SCAN_REASONING_EFFORT: 'xhigh',
      SOURCE_SCAN_DAY: 'monday',
      SOURCE_SCAN_TIME: '08:15',
      SOURCE_SCAN_TIME_ZONE: 'America/Chicago',
      SOURCE_SCAN_MAX_CANDIDATES: 10,
      AI_MAX_ITEMS_PER_RUN: 5,
      AI_DAILY_ITEM_LIMIT: 25,
      AI_REQUEST_TIMEOUT_MS: 5000,
    });
  });

  it('rejects an out-of-range port', () => {
    expect(() => parseEnv({ PORT: '70000' })).toThrow(EnvValidationError);
  });

  it('rejects a non-numeric port', () => {
    expect(() => parseEnv({ PORT: 'abc' })).toThrow(EnvValidationError);
  });

  it('rejects an unknown log level', () => {
    expect(() => parseEnv({ LOG_LEVEL: 'verbose' })).toThrow(EnvValidationError);
  });

  it('rejects an invalid node env', () => {
    expect(() => parseEnv({ NODE_ENV: 'staging' })).toThrow(EnvValidationError);
  });

  it('rejects an invalid daily refresh time', () => {
    expect(() => parseEnv({ DAILY_REFRESH_TIME: '24:00' })).toThrow(EnvValidationError);
  });

  it('rejects an invalid daily refresh time zone', () => {
    expect(() => parseEnv({ DAILY_REFRESH_TIME_ZONE: 'Local/Moon' })).toThrow(EnvValidationError);
  });

  it('rejects invalid weekly source scan settings', () => {
    expect(() => parseEnv({ SOURCE_SCAN_DAY: 'funday' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ SOURCE_SCAN_TIME: '25:00' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ SOURCE_SCAN_REASONING_EFFORT: 'maximum' })).toThrow(EnvValidationError);
    expect(() => parseEnv({ SOURCE_SCAN_TIME_ZONE: 'Local/Moon' })).toThrow(EnvValidationError);
  });
});
