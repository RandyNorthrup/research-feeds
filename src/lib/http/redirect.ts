const LOCAL_BIND_HOST = '0.0.0.0';
const LOOPBACK_HOST = '127.0.0.1';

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
