import { describe, expect, it } from 'vitest';

import { methodNotAllowed, rejectCrossOriginMutation } from '@/lib/http/request-guard';

describe('request mutation guard', () => {
  it('allows server-side and CLI requests without an Origin header', () => {
    const request = new Request('http://127.0.0.1:3000/api/ingest');

    expect(rejectCrossOriginMutation(request)).toBeNull();
  });

  it('allows same-origin browser mutations', () => {
    const request = new Request('http://127.0.0.1:3000/api/ingest', {
      headers: { origin: 'http://127.0.0.1:3000' },
    });

    expect(rejectCrossOriginMutation(request)).toBeNull();
  });

  it('allows reverse-proxy origin headers', () => {
    const request = new Request('http://0.0.0.0:3000/api/ingest', {
      headers: {
        origin: 'https://research.example.com',
        'x-forwarded-host': 'research.example.com',
        'x-forwarded-proto': 'https',
      },
    });

    expect(rejectCrossOriginMutation(request)).toBeNull();
  });

  it('blocks cross-origin browser mutations', async () => {
    const request = new Request('http://127.0.0.1:3000/api/ingest', {
      headers: { origin: 'https://attacker.example' },
    });

    const response = rejectCrossOriginMutation(request);

    expect(response?.status).toBe(403);
    await expect(response?.json()).resolves.toEqual({ error: 'Cross-origin mutation blocked.' });
  });

  it('returns an explicit Allow header for blocked methods', async () => {
    const response = methodNotAllowed('POST');

    expect(response.status).toBe(405);
    expect(response.headers.get('allow')).toBe('POST');
    await expect(response.json()).resolves.toEqual({ error: 'Method not allowed. Use POST.' });
  });
});
