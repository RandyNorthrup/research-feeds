import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { APP_VERSION } from '@/lib/constants';

describe('APP_VERSION', () => {
  it('stays in sync with package.json', () => {
    const pkgPath = fileURLToPath(new URL('../../package.json', import.meta.url));
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };
    expect(APP_VERSION).toBe(pkg.version);
  });
});
