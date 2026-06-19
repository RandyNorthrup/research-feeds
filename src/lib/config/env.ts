import { z } from 'zod';

import {
  DEFAULT_DAILY_REFRESH_TIME,
  DEFAULT_DAILY_REFRESH_TIME_ZONE,
  isValidDailyRefreshTime,
  isSupportedTimeZone,
} from '@/lib/scheduler/daily-refresh';

/** Permitted log verbosity levels, ordered least to most severe. */
const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
/** Permitted Node runtime modes. */
const NODE_ENVS = ['development', 'test', 'production'] as const;

const DEFAULT_PORT = 3000;
const MIN_PORT = 1;
const MAX_PORT = 65_535;
const DEFAULT_DATABASE_PATH = './data/research-feeds.db';
const DEFAULT_RETENTION_DAYS = 30;
const MIN_RETENTION_DAYS = 1;
const MAX_RETENTION_DAYS = 365;
const DEFAULT_BACKUP_DIR = './backups';
const DEFAULT_BACKUP_RETENTION_DAYS = 30;
const MIN_BACKUP_RETENTION_DAYS = 1;
const MAX_BACKUP_RETENTION_DAYS = 3_650;
const DEFAULT_OPENAI_MODEL = 'gpt-5.4-mini';
const DEFAULT_OPENAI_SUMMARY_MODEL = 'gpt-5.5';
const DEFAULT_SOURCE_SCAN_MODEL = 'gpt-5.5';
const DEFAULT_SOURCE_SCAN_REASONING_EFFORT = 'high';
const DEFAULT_SOURCE_SCAN_DAY = 'sunday';
const DEFAULT_SOURCE_SCAN_TIME = '07:00';
const DEFAULT_AI_MAX_ITEMS_PER_RUN = 12;
const DEFAULT_AI_DAILY_ITEM_LIMIT = 100;
const DEFAULT_AI_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_SOURCE_SCAN_MAX_CANDIDATES = 12;
const MIN_AI_ITEMS_PER_RUN = 1;
const MAX_AI_ITEMS_PER_RUN = 50;
const MIN_AI_DAILY_ITEM_LIMIT = 1;
const MAX_AI_DAILY_ITEM_LIMIT = 1_000;
const MIN_AI_REQUEST_TIMEOUT_MS = 1_000;
const MAX_AI_REQUEST_TIMEOUT_MS = 120_000;
const MIN_SOURCE_SCAN_CANDIDATES = 1;
const MAX_SOURCE_SCAN_CANDIDATES = 25;
const SOURCE_SCAN_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
const SOURCE_SCAN_REASONING_EFFORTS = ['low', 'medium', 'high', 'xhigh'] as const;

const OPTIONAL_TEXT = z.preprocess(
  (value) => (value === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

export type LogLevel = (typeof LOG_LEVELS)[number];

const envSchema = z.object({
  NODE_ENV: z.enum(NODE_ENVS).default('development'),
  PORT: z.coerce.number().int().min(MIN_PORT).max(MAX_PORT).default(DEFAULT_PORT),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
  DATABASE_PATH: z.string().trim().min(1).default(DEFAULT_DATABASE_PATH),
  DAILY_REFRESH_TIME: z
    .string()
    .trim()
    .refine(isValidDailyRefreshTime, 'Must use HH:MM 24-hour format.')
    .default(DEFAULT_DAILY_REFRESH_TIME),
  DAILY_REFRESH_TIME_ZONE: z
    .string()
    .trim()
    .refine(isSupportedTimeZone, 'Must be a supported IANA time zone.')
    .default(DEFAULT_DAILY_REFRESH_TIME_ZONE),
  RETENTION_DAYS: z.coerce
    .number()
    .int()
    .min(MIN_RETENTION_DAYS)
    .max(MAX_RETENTION_DAYS)
    .default(DEFAULT_RETENTION_DAYS),
  BACKUP_DIR: z.string().trim().min(1).default(DEFAULT_BACKUP_DIR),
  BACKUP_RETENTION_DAYS: z.coerce
    .number()
    .int()
    .min(MIN_BACKUP_RETENTION_DAYS)
    .max(MAX_BACKUP_RETENTION_DAYS)
    .default(DEFAULT_BACKUP_RETENTION_DAYS),
  OPENAI_API_KEY: OPTIONAL_TEXT,
  OPENAI_MODEL: z.string().trim().min(1).default(DEFAULT_OPENAI_MODEL),
  OPENAI_SUMMARY_MODEL: z.string().trim().min(1).default(DEFAULT_OPENAI_SUMMARY_MODEL),
  SOURCE_SCAN_MODEL: z.string().trim().min(1).default(DEFAULT_SOURCE_SCAN_MODEL),
  SOURCE_SCAN_REASONING_EFFORT: z
    .enum(SOURCE_SCAN_REASONING_EFFORTS)
    .default(DEFAULT_SOURCE_SCAN_REASONING_EFFORT),
  SOURCE_SCAN_DAY: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.enum(SOURCE_SCAN_DAYS))
    .default(DEFAULT_SOURCE_SCAN_DAY),
  SOURCE_SCAN_TIME: z
    .string()
    .trim()
    .refine(isValidDailyRefreshTime, 'Must use HH:MM 24-hour format.')
    .default(DEFAULT_SOURCE_SCAN_TIME),
  SOURCE_SCAN_TIME_ZONE: z
    .string()
    .trim()
    .refine(isSupportedTimeZone, 'Must be a supported IANA time zone.')
    .default(DEFAULT_DAILY_REFRESH_TIME_ZONE),
  SOURCE_SCAN_MAX_CANDIDATES: z.coerce
    .number()
    .int()
    .min(MIN_SOURCE_SCAN_CANDIDATES)
    .max(MAX_SOURCE_SCAN_CANDIDATES)
    .default(DEFAULT_SOURCE_SCAN_MAX_CANDIDATES),
  AI_MAX_ITEMS_PER_RUN: z.coerce
    .number()
    .int()
    .min(MIN_AI_ITEMS_PER_RUN)
    .max(MAX_AI_ITEMS_PER_RUN)
    .default(DEFAULT_AI_MAX_ITEMS_PER_RUN),
  AI_DAILY_ITEM_LIMIT: z.coerce
    .number()
    .int()
    .min(MIN_AI_DAILY_ITEM_LIMIT)
    .max(MAX_AI_DAILY_ITEM_LIMIT)
    .default(DEFAULT_AI_DAILY_ITEM_LIMIT),
  AI_REQUEST_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(MIN_AI_REQUEST_TIMEOUT_MS)
    .max(MAX_AI_REQUEST_TIMEOUT_MS)
    .default(DEFAULT_AI_REQUEST_TIMEOUT_MS),
});

/** Validated, fully-resolved runtime configuration. */
export type Env = z.infer<typeof envSchema>;

/** Thrown when the process environment fails schema validation. */
export class EnvValidationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'EnvValidationError';
  }
}

/**
 * Validate an environment source against the schema.
 *
 * Pure and side-effect free so it can be unit-tested with arbitrary input.
 * Accepts the raw environment shape (untrusted string map) rather than the
 * augmented `NodeJS.ProcessEnv`, since the whole point is to validate it.
 * Throws {@link EnvValidationError} (never returns partial data) so callers
 * fail fast instead of running with an invalid configuration.
 */
export function parseEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new EnvValidationError(`Invalid environment configuration: ${details}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Memoized accessor for the validated environment (parsed once per process). */
export function getEnv(): Env {
  cached ??= parseEnv();
  return cached;
}

export function resetEnvForTests(): void {
  cached = undefined;
}
