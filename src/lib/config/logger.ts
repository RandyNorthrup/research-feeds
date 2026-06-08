/* eslint-disable no-console --
 * This module is the single sanctioned `console` boundary for the app (see
 * AGENTS.md). It deliberately uses `console.*` rather than `process.stdout`
 * so it is safe in both the Node.js and Edge runtimes (Next compiles
 * instrumentation for both). All other code logs through this module.
 */
import { getEnv, type LogLevel } from '@/lib/config/env';

/** Severity ranking used to gate output against the configured `LOG_LEVEL`. */
const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/** Structured key/value pairs attached to a log line. */
export type LogFields = Record<string, unknown>;

function emit(level: LogLevel, message: string, fields?: LogFields): void {
  if (LEVEL_PRIORITY[level] < LEVEL_PRIORITY[getEnv().LOG_LEVEL]) {
    return;
  }
  const line = JSON.stringify({
    level,
    time: new Date().toISOString(),
    message,
    ...fields,
  });
  // console.error/warn write to stderr; console.log writes to stdout.
  switch (level) {
    case 'error':
      console.error(line);
      break;
    case 'warn':
      console.warn(line);
      break;
    default:
      console.log(line);
  }
}

/** Minimal structured, level-gated logger. */
export const logger = {
  debug: (message: string, fields?: LogFields): void => {
    emit('debug', message, fields);
  },
  info: (message: string, fields?: LogFields): void => {
    emit('info', message, fields);
  },
  warn: (message: string, fields?: LogFields): void => {
    emit('warn', message, fields);
  },
  error: (message: string, fields?: LogFields): void => {
    emit('error', message, fields);
  },
} as const;
