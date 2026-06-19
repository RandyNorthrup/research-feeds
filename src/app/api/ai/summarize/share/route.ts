import { NextResponse } from 'next/server';

import { ensureArticleShareEmail } from '@/lib/ai/article-share';
import { rejectCrossOriginMutation } from '@/lib/http/request-guard';

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Article share failed.';
}

function formText(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  return typeof value === 'string' && value.length > 0 ? value : null;
}

async function safeFormData(request: Request): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const blocked = rejectCrossOriginMutation(request);
  if (blocked !== null) {
    return blocked;
  }

  const formData = await safeFormData(request);
  if (formData === null) {
    return NextResponse.json({ error: 'Invalid form data.' }, { status: 400 });
  }

  const itemId = formText(formData, 'itemId');

  if (itemId === null) {
    return NextResponse.json({ error: 'Missing itemId.' }, { status: 400 });
  }

  try {
    const { email, summary } = await ensureArticleShareEmail(itemId);
    return NextResponse.json({
      share: email,
      summary: {
        itemId: summary.itemId,
        title: summary.title,
        tldr: summary.tldr,
        generatedAt: summary.generatedAt,
      },
    });
  } catch (error) {
    return NextResponse.json({ error: errorMessage(error) }, { status: 400 });
  }
}
