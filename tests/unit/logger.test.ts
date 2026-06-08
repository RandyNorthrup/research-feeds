import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '@/lib/config/logger';

// These tests rely on the default LOG_LEVEL ("info") — the vitest process does
// not set LOG_LEVEL, so debug is below threshold and info/warn/error are not.

describe('logger', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes info as a single structured JSON line to stdout (console.log)', () => {
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined);

    logger.info('hello', { requestId: 'abc' });

    expect(log).toHaveBeenCalledTimes(1);
    const line = log.mock.calls[0]?.[0];
    expect(typeof line).toBe('string');
    const parsed = JSON.parse(line as string) as Record<string, unknown>;
    expect(parsed).toMatchObject({ level: 'info', message: 'hello', requestId: 'abc' });
    expect(typeof parsed.time).toBe('string');
  });

  it('suppresses debug below the configured threshold', () => {
    const log = vi.spyOn(console, 'log').mockReturnValue(undefined);

    logger.debug('should not appear');

    expect(log).not.toHaveBeenCalled();
  });

  it('routes warn and error to stderr (console.warn / console.error)', () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
    const error = vi.spyOn(console, 'error').mockReturnValue(undefined);

    logger.warn('careful');
    logger.error('boom');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
