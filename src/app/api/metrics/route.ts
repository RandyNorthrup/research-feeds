import { NextResponse } from 'next/server';

import { latestMetrics } from '@/lib/metrics/service';

export function GET() {
  return NextResponse.json({ metrics: latestMetrics() });
}
