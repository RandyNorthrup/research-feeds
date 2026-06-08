import { z } from 'zod';

/** Permitted log verbosity levels, ordered least → most severe. */
const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
/** Permitted Node runtime modes. */
const NODE_ENVS = ['development', 'test', 'production'] as const;

const DEFAULT_PORT = 3000;
const MIN_PORT = 1;
const MAX_PORT = 65_535;

export type LogLevel = (typeof LOG_LEVELS)[number];

const envSchema = z.object({
  NODE_ENV: z.enum(NODE_ENVS).default('development'),
  PORT: z.coerce.number().int().min(MIN_PORT).max(MAX_PORT).default(DEFAULT_PORT),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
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
