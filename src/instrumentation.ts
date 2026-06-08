import { getEnv } from '@/lib/config/env';
import { logger } from '@/lib/config/logger';

/**
 * Next.js server startup hook. Validating the environment here makes the
 * process fail fast on misconfiguration instead of erroring deep in a request.
 */
export function register(): void {
  const env = getEnv();
  logger.info('app starting', {
    nodeEnv: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    port: env.PORT,
  });
}
