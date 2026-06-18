import { NextResponse } from 'next/server';

import { discoverFeeds } from '@/lib/sources/discovery';

function urlFromRequest(request: Request): string | null {
  const url = new URL(request.url);
  return url.searchParams.get('url');
}

export async function GET(request: Request) {
  const rawUrl = urlFromRequest(request);
  if (rawUrl === null || rawUrl.length === 0) {
    return NextResponse.json({ error: 'Missing url.' }, { status: 400 });
  }

  try {
    return NextResponse.json({ feeds: await discoverFeeds(rawUrl) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown discovery error.' },
      { status: 400 },
    );
  }
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const rawUrl = formData.get('url');
  if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
    return NextResponse.json({ error: 'Missing url.' }, { status: 400 });
  }

  try {
    return NextResponse.json({ feeds: await discoverFeeds(rawUrl) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown discovery error.' },
      { status: 400 },
    );
  }
}
