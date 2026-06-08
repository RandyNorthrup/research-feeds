import type { NextConfig } from 'next';

/**
 * Security response headers applied to every route.
 *
 * A nonce-based Content-Security-Policy is intentionally deferred to Milestone 3
 * (when the authenticated, dynamic UI exists) rather than shipping a permissive
 * `unsafe-inline` policy now. See PLAN.md §9.
 *
 * `Strict-Transport-Security` is sent unconditionally; browsers ignore it over
 * plain HTTP, and the deployment model assumes TLS is terminated by a reverse
 * proxy (PLAN.md Q5).
 */
const SECURITY_HEADERS: ReadonlyArray<{ key: string; value: string }> = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'off' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains',
  },
];

const ALL_ROUTES = '/:path*';

const nextConfig: NextConfig = {
  // Emit a self-contained server bundle for the Docker image.
  output: 'standalone',
  reactStrictMode: true,
  // Do not advertise the framework in responses.
  poweredByHeader: false,
  async headers() {
    return [{ source: ALL_ROUTES, headers: [...SECURITY_HEADERS] }];
  },
};

export default nextConfig;
