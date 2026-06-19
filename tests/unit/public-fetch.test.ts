import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchPublicResource } from '@/lib/http/public-fetch';
import { SourceUrlValidationError } from '@/lib/sources/validation';

const lookupMock = vi.hoisted(() => vi.fn());

vi.mock('node:dns/promises', () => ({
  lookup: lookupMock,
}));

const PUBLIC_TEST_RECORDS = [{ address: '93.184.216.34', family: 4 }];

beforeEach(() => {
  lookupMock.mockReset();
  lookupMock.mockResolvedValue(PUBLIC_TEST_RECORDS);
  vi.unstubAllGlobals();
});

describe('fetchPublicResource', () => {
  it('resolves public hostnames before fetching', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('ok', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchPublicResource('https://example.com/feed.xml', {}, 1_000);

    expect(response.status).toBe(200);
    expect(lookupMock).toHaveBeenCalledWith('example.com', { all: true, verbatim: true });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects hostnames that resolve to private addresses before fetch', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    lookupMock.mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);

    await expect(
      fetchPublicResource('https://internal.example/feed.xml', {}, 1_000),
    ).rejects.toThrow(SourceUrlValidationError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects redirects to private targets', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(null, {
          status: 302,
          headers: { location: 'http://127.0.0.1/admin' },
        }),
      ),
    );

    await expect(fetchPublicResource('https://example.com/feed.xml', {}, 1_000)).rejects.toThrow(
      SourceUrlValidationError,
    );
  });
});
