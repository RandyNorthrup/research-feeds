import { NextResponse, type NextRequest } from 'next/server';

const NONCE_BYTES = 16;
const STATIC_ASSET_PATTERN = /\.(?:ico|png|jpg|jpeg|svg|gif|webp|css|js|map|txt|xml)$/;

function nonce(): string {
  const bytes = new Uint8Array(NONCE_BYTES);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

function contentSecurityPolicy(requestNonce: string): string {
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    `script-src 'self' 'nonce-${requestNonce}' 'strict-dynamic'`,
    `style-src 'self' 'nonce-${requestNonce}'`,
  ].join('; ');
}

export function proxy(request: NextRequest) {
  if (STATIC_ASSET_PATTERN.test(request.nextUrl.pathname)) {
    return NextResponse.next();
  }

  const requestNonce = nonce();
  const csp = contentSecurityPolicy(requestNonce);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', requestNonce);
  requestHeaders.set('content-security-policy', csp);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });
  response.headers.set('content-security-policy', csp);

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml).*)'],
};
