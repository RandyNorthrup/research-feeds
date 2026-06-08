import { describe, expect, it } from 'vitest';

import { EnvValidationError, parseEnv } from '@/lib/config/env';

describe('parseEnv', () => {
  it('applies defaults when values are absent', () => {
    expect(parseEnv({})).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      LOG_LEVEL: 'info',
    });
  });

  it('coerces and accepts valid overrides', () => {
    expect(parseEnv({ NODE_ENV: 'production', PORT: '8080', LOG_LEVEL: 'debug' })).toEqual({
      NODE_ENV: 'production',
      PORT: 8080,
      LOG_LEVEL: 'debug',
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
