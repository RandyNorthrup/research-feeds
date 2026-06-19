import { NextResponse } from 'next/server';

import { methodNotAllowed, rejectCrossOriginMutation } from '@/lib/http/request-guard';
import { discoverFeeds } from '@/lib/sources/discovery';

export function GET() {
  return methodNotAllowed('POST');
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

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
