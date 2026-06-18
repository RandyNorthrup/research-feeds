import { describe, expect, it } from 'vitest';

import { EnvValidationError, parseEnv } from '@/lib/config/env';

describe('parseEnv', () => {
  it('applies defaults when values are absent', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
      DATABASE_PATH: './data/in-the-know.db',
      INGEST_CRON: '0 * * * *',
      RETENTION_DAYS: 30,
      BACKUP_DIR: './backups',
      BACKUP_RETENTION_DAYS: 30,
      OPENAI_API_KEY: undefined,
      AI_CURATION_ENABLED: false,
      AI_UI_ENABLED: false,
      OPENAI_MODEL: 'gpt-5.4-mini',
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
        INGEST_CRON: '*/15 * * * *',
        RETENTION_DAYS: '14',
        BACKUP_DIR: './safe-backups',
        BACKUP_RETENTION_DAYS: '90',
        OPENAI_API_KEY: 'sk-test',
        AI_CURATION_ENABLED: 'true',
        AI_UI_ENABLED: 'true',
        OPENAI_MODEL: 'gpt-test',
        AI_MAX_ITEMS_PER_RUN: '5',
        AI_DAILY_ITEM_LIMIT: '25',
        AI_REQUEST_TIMEOUT_MS: '5000',
      }),
    ).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      LOG_LEVEL: 'debug',
      DATABASE_PATH: './tmp.db',
      INGEST_CRON: '*/15 * * * *',
      RETENTION_DAYS: 14,
      BACKUP_DIR: './safe-backups',
      BACKUP_RETENTION_DAYS: 90,
      OPENAI_API_KEY: 'sk-test',
      AI_CURATION_ENABLED: true,
      AI_UI_ENABLED: true,
      OPENAI_MODEL: 'gpt-test',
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
});
