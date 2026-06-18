import { describe, expect, it } from 'vitest';

import { appRedirectUrl } from '@/lib/http/redirect';

describe('appRedirectUrl', () => {
  it('uses the request host header instead of the internal bind host', () => {
    const request = new Request('http://0.0.0.0:3000/api/sources', {
      headers: { host: '127.0.0.1:3000' },
    });

    expect(appRedirectUrl(request).toString()).toBe('http://127.0.0.1:3000/');
  });
});
