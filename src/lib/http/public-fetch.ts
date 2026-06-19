import {
  assertOfficialSourceUrlResolvesPublicly,
  validateOfficialSourceUrl,
} from '@/lib/sources/validation';

const MAX_PUBLIC_FETCH_REDIRECTS = 5;
const REDIRECT_STATUS_MIN = 300;
const REDIRECT_STATUS_MAX = 399;

type PublicFetchInit = Omit<RequestInit, 'redirect' | 'signal'>;

function isRedirect(response: Response): boolean {
  return response.status >= REDIRECT_STATUS_MIN && response.status <= REDIRECT_STATUS_MAX;
}

async function fetchPublicUrl(
  url: URL,
  init: PublicFetchInit,
  timeoutMs: number,
  redirectsRemaining: number,
): Promise<Response> {
  await assertOfficialSourceUrlResolvesPublicly(url);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      ...init,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (!isRedirect(response)) {
      return response;
    }

    const location = response.headers.get('location');
    if (location === null) {
      return response;
    }

    if (redirectsRemaining <= 0) {
      throw new Error('Too many redirects while fetching public source.');
    }

    const redirectedUrl = validateOfficialSourceUrl(new URL(location, url).toString());
    return await fetchPublicUrl(redirectedUrl, init, timeoutMs, redirectsRemaining - 1);
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchPublicResource(
  rawUrl: URL | string,
  init: PublicFetchInit,
  timeoutMs: number,
): Promise<Response> {
  const url = validateOfficialSourceUrl(rawUrl.toString());
  return fetchPublicUrl(url, init, timeoutMs, MAX_PUBLIC_FETCH_REDIRECTS);
}
