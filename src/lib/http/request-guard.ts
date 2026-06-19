import { NextResponse } from 'next/server';

const FORBIDDEN_STATUS = 403;
const METHOD_NOT_ALLOWED_STATUS = 405;
const FORWARDED_VALUE_SEPARATOR = ',';

function firstForwardedValue(value: string | null): string | null {
  return value?.split(FORWARDED_VALUE_SEPARATOR)[0]?.trim() || null;
}

function forwardedOrigin(request: Request): string | null {
  const host = firstForwardedValue(request.headers.get('x-forwarded-host'));
  if (host === null) {
    return null;
  }

  const proto =
    firstForwardedValue(request.headers.get('x-forwarded-proto')) ?? new URL(request.url).protocol;
  return `${proto.replace(/:$/, '')}://${host}`;
}

function allowedOrigins(request: Request): ReadonlySet<string> {
  const requestUrl = new URL(request.url);
  const origins = new Set([requestUrl.origin]);
  const forwarded = forwardedOrigin(request);
  if (forwarded !== null) {
    origins.add(forwarded);
  }

  return origins;
}

export function rejectCrossOriginMutation(request: Request): NextResponse | null {
  const origin = request.headers.get('origin');
  if (origin === null) {
    return null;
  }

  if (allowedOrigins(request).has(origin)) {
    return null;
  }

  return NextResponse.json(
    { error: 'Cross-origin mutation blocked.' },
    { status: FORBIDDEN_STATUS },
  );
}

export function methodNotAllowed(...allowedMethods: readonly string[]): NextResponse {
  return NextResponse.json(
    { error: `Method not allowed. Use ${allowedMethods.join(', ')}.` },
    {
      status: METHOD_NOT_ALLOWED_STATUS,
      headers: { Allow: allowedMethods.join(', ') },
    },
  );
}
