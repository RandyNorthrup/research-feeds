const LOCAL_BIND_HOST = '0.0.0.0';
const LOOPBACK_HOST = '127.0.0.1';
const RETURN_VIEWS = ['feed', 'saved', 'settings', 'status'] as const;

type ReturnView = (typeof RETURN_VIEWS)[number];

function isReturnView(value: FormDataEntryValue | null): value is ReturnView {
  return typeof value === 'string' && RETURN_VIEWS.includes(value as ReturnView);
}

export function appRedirectUrl(request: Request, pathname = '/'): URL {
  const requestUrl = new URL(request.url);
  const host = request.headers.get('host');
  const forwardedProto = request.headers.get('x-forwarded-proto');
  const protocol = forwardedProto ?? requestUrl.protocol.replace(':', '');

  if (host !== null && host.length > 0) {
    return new URL(pathname, `${protocol}://${host}`);
  }

  if (requestUrl.hostname === LOCAL_BIND_HOST) {
    requestUrl.hostname = LOOPBACK_HOST;
  }

  return new URL(pathname, requestUrl);
}

export function applyReturnView(redirectUrl: URL, formData: FormData): void {
  const returnView = formData.get('returnView');
  if (!isReturnView(returnView) || returnView === 'feed') {
    return;
  }

  redirectUrl.searchParams.set('view', returnView);
}
