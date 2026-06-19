import { eq } from 'drizzle-orm';

import {
  generateArticleSummary,
  getArticleSummary,
  type ArticleSummary,
} from '@/lib/ai/article-summary';
import { getDb } from '@/lib/db/client';
import { items, sources } from '@/lib/db/schema';

const SHARE_HEADER = 'Research Feeds';
const MAILTO_SCHEME = 'mailto:';
const SUBJECT_PREFIX = 'Research Feeds';
const EMPTY_RECIPIENT = '';
const MAX_SUBJECT_LENGTH = 140;
const MAX_MAILTO_BODY_LENGTH = 6_000;
const TRUNCATION_NOTICE =
  '\n\n[Email body truncated for mail client length. Open Research Feeds for full summary details.]';

export type ArticleShareEmail = {
  subject: string;
  body: string;
  mailtoHref: string;
};

type ArticleShareMetadata = {
  sourceName: string;
};

export type ArticleShareEmailInput = {
  summary: ArticleSummary;
  metadata: ArticleShareMetadata;
};

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? value.slice(0, maxLength).trim() : value;
}

function referenceBlock(summary: ArticleSummary): string {
  const referenceLinks = summary.referenceLinks.filter((link) => link.url !== summary.sourceUrl);
  if (referenceLinks.length === 0) {
    return '';
  }

  return `\n\nReferenced links\n${referenceLinks
    .map((link) => `${link.title}\n${link.url}`)
    .join('\n\n')}`;
}

function mailtoHref(subject: string, body: string): string {
  return `${MAILTO_SCHEME}${EMPTY_RECIPIENT}?subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(body)}`;
}

function truncateMailBody(body: string): string {
  if (body.length <= MAX_MAILTO_BODY_LENGTH) {
    return body;
  }

  return `${truncate(body, MAX_MAILTO_BODY_LENGTH - TRUNCATION_NOTICE.length)}${TRUNCATION_NOTICE}`;
}

function articleShareMetadata(itemId: string): ArticleShareMetadata {
  const item = getDb()
    .select({
      sourceName: sources.name,
    })
    .from(items)
    .innerJoin(sources, eq(items.sourceId, sources.id))
    .where(eq(items.id, itemId))
    .get();

  if (item === undefined) {
    throw new Error('Article item not found.');
  }

  return {
    sourceName: item.sourceName,
  };
}

export function buildArticleShareEmail(input: ArticleShareEmailInput): ArticleShareEmail {
  const subject = truncate(`${SUBJECT_PREFIX}: ${input.summary.title}`, MAX_SUBJECT_LENGTH);
  const body = truncateMailBody(`${SHARE_HEADER}

${input.metadata.sourceName}
${input.summary.title}
${input.summary.sourceUrl}

TLDR
${input.summary.tldr}${referenceBlock(input.summary)}
`);

  return {
    subject,
    body,
    mailtoHref: mailtoHref(subject, body),
  };
}

export async function ensureArticleShareEmail(itemId: string): Promise<{
  email: ArticleShareEmail;
  summary: ArticleSummary;
}> {
  const summary = getArticleSummary(itemId) ?? (await generateArticleSummary(itemId));
  return {
    email: buildArticleShareEmail({
      summary,
      metadata: articleShareMetadata(itemId),
    }),
    summary,
  };
}
