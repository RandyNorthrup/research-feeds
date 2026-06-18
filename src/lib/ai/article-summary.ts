import crypto from 'node:crypto';

import * as cheerio from 'cheerio';
import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { getOpenAiClient } from '@/lib/ai/client';
import { getEnv } from '@/lib/config/env';
import { getAppSettings } from '@/lib/dashboard/preferences';
import { getDb } from '@/lib/db/client';
import {
  aiArticleSummaries,
  aiRuns,
  aiUsageEvents,
  items,
  promptVersions,
  sources,
} from '@/lib/db/schema';
import { recordMetric } from '@/lib/metrics/service';
import { validatePublicFeedUrl } from '@/lib/sources/validation';

const PROMPT_VERSION = 'ai-article-summary-v1';
const PROMPT_PURPOSE = 'article-tldr-summary';
const PROMPT_INSTRUCTIONS =
  'Summarize one fetched article into a concise TLDR and key points using only supplied article text and reference links.';
const OPENAI_PROVIDER = 'openai';
const GPT_54_MINI_INPUT_MICRO_USD_PER_MILLION_TOKENS = 750_000;
const GPT_54_MINI_OUTPUT_MICRO_USD_PER_MILLION_TOKENS = 4_500_000;
const TOKENS_PER_MILLION = 1_000_000;
const ARTICLE_FETCH_TIMEOUT_MS = 20_000;
const MAX_ARTICLE_BYTES = 2_000_000;
const MAX_ARTICLE_TEXT_CHARS = 18_000;
const MIN_ARTICLE_TEXT_CHARS = 240;
const MAX_REFERENCE_LINKS = 10;
const MAX_REFERENCE_TITLE_LENGTH = 120;
const MAX_SUMMARY_KEY_POINTS = 6;
const SCORELESS_ITEM_COUNT = 0;
const SUMMARY_ITEM_COUNT = 1;
const OPENAI_SUMMARY_FAILURE_MESSAGE = 'OpenAI article summary request failed.';

type ReferenceLink = {
  title: string;
  url: string;
};

type ArticleDocument = {
  title: string;
  text: string;
  referenceLinks: readonly ReferenceLink[];
};

export type ArticleSummary = {
  itemId: string;
  title: string;
  tldr: string;
  summaryHtml: string;
  referenceLinks: readonly ReferenceLink[];
  sourceUrl: string;
  generatedAt: string;
};

const aiSummarySchema = z
  .object({
    tldr: z.string().min(1),
    key_points: z.array(z.string().min(1)).min(1).max(MAX_SUMMARY_KEY_POINTS),
    reference_links: z
      .array(
        z
          .object({
            title: z.string().min(1),
            url: z.string().url(),
          })
          .strict(),
      )
      .max(MAX_REFERENCE_LINKS),
  })
  .strict();

const usageSchema = z
  .object({
    input_tokens: z.number().int().nonnegative().optional(),
    output_tokens: z.number().int().nonnegative().optional(),
    total_tokens: z.number().int().nonnegative().optional(),
  })
  .passthrough();

const aiSummaryJsonSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['tldr', 'key_points', 'reference_links'],
  properties: {
    tldr: { type: 'string' },
    key_points: {
      type: 'array',
      minItems: 1,
      maxItems: MAX_SUMMARY_KEY_POINTS,
      items: { type: 'string' },
    },
    reference_links: {
      type: 'array',
      maxItems: MAX_REFERENCE_LINKS,
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['title', 'url'],
        properties: {
          title: { type: 'string' },
          url: { type: 'string' },
        },
      },
    },
  },
} as const;

type AiSummaryResponse = z.infer<typeof aiSummarySchema>;

type PricingSnapshot = {
  source: string;
  model: string;
  inputMicroUsdPerMillionTokens: number;
  outputMicroUsdPerMillionTokens: number;
};

const PRICING_BY_MODEL: Readonly<Record<string, Omit<PricingSnapshot, 'model'>>> = {
  'gpt-5.4-mini': {
    source: 'OpenAI pricing page verified 2026-06-18',
    inputMicroUsdPerMillionTokens: GPT_54_MINI_INPUT_MICRO_USD_PER_MILLION_TOKENS,
    outputMicroUsdPerMillionTokens: GPT_54_MINI_OUTPUT_MICRO_USD_PER_MILLION_TOKENS,
  },
};

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isProviderError(error: unknown): boolean {
  return error !== null && typeof error === 'object' && 'status' in error;
}

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? value.slice(0, maxLength).trim() : value;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttribute(value: string): string {
  return escapeHtml(value).replaceAll('`', '&#96;');
}

function articleSummaryFromRow(
  row: typeof aiArticleSummaries.$inferSelect | undefined,
): ArticleSummary | null {
  if (row === undefined) {
    return null;
  }

  return {
    itemId: row.itemId,
    title: row.title,
    tldr: row.tldr,
    summaryHtml: row.summaryHtml,
    referenceLinks: JSON.parse(row.referenceLinksJson) as readonly ReferenceLink[],
    sourceUrl: row.sourceUrl,
    generatedAt: row.generatedAt,
  };
}

async function readCappedResponseText(response: Response): Promise<string> {
  if (response.body === null) {
    return (await response.text()).slice(0, MAX_ARTICLE_BYTES);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytesRead = 0;
  let html = '';

  while (true) {
    const result = await reader.read();
    if (result.done) {
      break;
    }

    bytesRead += result.value.byteLength;
    if (bytesRead > MAX_ARTICLE_BYTES) {
      await reader.cancel();
      throw new Error('Article is too large to summarize.');
    }

    html += decoder.decode(result.value, { stream: true });
  }

  return html + decoder.decode();
}

function extractReferenceLinks($: cheerio.CheerioAPI, pageUrl: URL): readonly ReferenceLink[] {
  const links = new Map<string, ReferenceLink>();
  const root = $('article').first().length > 0 ? $('article').first() : $('main, body').first();

  root.find('a[href]').each((_, element) => {
    if (links.size >= MAX_REFERENCE_LINKS) {
      return;
    }

    const href = $(element).attr('href');
    if (href === undefined || href.startsWith('#')) {
      return;
    }

    try {
      const url = validatePublicFeedUrl(new URL(href, pageUrl).toString()).toString();
      const title = truncate(
        normalizeWhitespace($(element).text()) || url,
        MAX_REFERENCE_TITLE_LENGTH,
      );
      links.set(url, { title, url });
    } catch {
      // Ignore malformed or private article links; exports include only public references.
    }
  });

  return Array.from(links.values());
}

function extractArticleDocument(
  html: string,
  pageUrl: URL,
  fallbackTitle: string,
): ArticleDocument {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, iframe, form, nav, footer, header, aside').remove();
  const title = truncate(
    normalizeWhitespace(
      $('meta[property="og:title"]').attr('content') ??
        $('h1').first().text() ??
        $('title').first().text() ??
        fallbackTitle,
    ),
    MAX_REFERENCE_TITLE_LENGTH,
  );
  const articleRoot = $('article').first();
  const mainRoot = $('main').first();
  const rawText =
    articleRoot.length > 0
      ? articleRoot.text()
      : mainRoot.length > 0
        ? mainRoot.text()
        : $('body').text();
  const text = truncate(normalizeWhitespace(rawText), MAX_ARTICLE_TEXT_CHARS);

  if (text.length < MIN_ARTICLE_TEXT_CHARS) {
    throw new Error('Article did not expose enough readable text to summarize.');
  }

  return {
    title: title.length === 0 ? fallbackTitle : title,
    text,
    referenceLinks: extractReferenceLinks($, pageUrl),
  };
}

async function fetchArticleDocument(
  rawUrl: string,
  fallbackTitle: string,
): Promise<ArticleDocument> {
  const url = validatePublicFeedUrl(rawUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ARTICLE_FETCH_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        accept: 'text/html,text/plain,application/xhtml+xml',
        'user-agent': 'InTheKnowBot/0.1 (+local personal article summary)',
      },
    });

    if (!response.ok) {
      throw new Error(`Article fetch failed with status ${response.status}.`);
    }

    const contentType = response.headers.get('content-type') ?? '';
    const normalizedType = contentType.toLowerCase();
    if (
      normalizedType.length > 0 &&
      !normalizedType.includes('html') &&
      !normalizedType.includes('text/plain')
    ) {
      throw new Error(`Article returned unsupported content type: ${contentType}.`);
    }

    return extractArticleDocument(await readCappedResponseText(response), url, fallbackTitle);
  } finally {
    clearTimeout(timeout);
  }
}

function ensurePromptVersion(now: string): void {
  getDb()
    .insert(promptVersions)
    .values({
      id: PROMPT_VERSION,
      purpose: PROMPT_PURPOSE,
      instructions: PROMPT_INSTRUCTIONS,
      createdAt: now,
    })
    .onConflictDoNothing()
    .run();
}

function insertRun(runId: string, model: string): void {
  const now = new Date().toISOString();
  ensurePromptVersion(now);
  getDb()
    .insert(aiRuns)
    .values({
      id: runId,
      startedAt: now,
      finishedAt: null,
      status: 'running',
      model,
      promptVersion: PROMPT_VERSION,
      itemsAttempted: SUMMARY_ITEM_COUNT,
      itemsScored: SCORELESS_ITEM_COUNT,
      errorMessage: null,
    })
    .run();
}

function finishRun(runId: string, status: 'success' | 'failed', errorMessage: string | null): void {
  getDb()
    .update(aiRuns)
    .set({
      finishedAt: new Date().toISOString(),
      status,
      itemsScored: status === 'success' ? SUMMARY_ITEM_COUNT : SCORELESS_ITEM_COUNT,
      errorMessage,
    })
    .where(eq(aiRuns.id, runId))
    .run();
}

function persistUsage(runId: string, model: string, usage: unknown): void {
  const parsed = usageSchema.safeParse(usage);
  if (!parsed.success) {
    return;
  }

  const inputTokens = parsed.data.input_tokens ?? SCORELESS_ITEM_COUNT;
  const outputTokens = parsed.data.output_tokens ?? SCORELESS_ITEM_COUNT;
  const totalTokens = parsed.data.total_tokens ?? inputTokens + outputTokens;
  const pricing = PRICING_BY_MODEL[model] ?? {
    source: 'No verified local pricing snapshot for this model.',
    inputMicroUsdPerMillionTokens: SCORELESS_ITEM_COUNT,
    outputMicroUsdPerMillionTokens: SCORELESS_ITEM_COUNT,
  };
  const pricingSnapshot: PricingSnapshot = {
    source: pricing.source,
    model,
    inputMicroUsdPerMillionTokens: pricing.inputMicroUsdPerMillionTokens,
    outputMicroUsdPerMillionTokens: pricing.outputMicroUsdPerMillionTokens,
  };
  const estimatedCostMicroUsd = Math.round(
    (inputTokens * pricing.inputMicroUsdPerMillionTokens +
      outputTokens * pricing.outputMicroUsdPerMillionTokens) /
      TOKENS_PER_MILLION,
  );

  getDb()
    .insert(aiUsageEvents)
    .values({
      id: crypto.randomUUID(),
      runId,
      provider: OPENAI_PROVIDER,
      model,
      inputTokens,
      outputTokens,
      totalTokens,
      estimatedCostMicroUsd,
      pricingSnapshotJson: JSON.stringify(pricingSnapshot),
      createdAt: new Date().toISOString(),
    })
    .run();
}

function referenceLinksForHtml(
  sourceLink: ReferenceLink,
  articleLinks: readonly ReferenceLink[],
  aiLinks: readonly ReferenceLink[],
): readonly ReferenceLink[] {
  const merged = new Map<string, ReferenceLink>();
  merged.set(sourceLink.url, sourceLink);
  for (const link of [...aiLinks, ...articleLinks]) {
    if (merged.size >= MAX_REFERENCE_LINKS) {
      break;
    }
    merged.set(link.url, link);
  }

  return Array.from(merged.values());
}

function aiReferencesFrom(
  response: AiSummaryResponse,
  allowedLinks: ReadonlyMap<string, ReferenceLink>,
): readonly ReferenceLink[] {
  return response.reference_links
    .map((link) => allowedLinks.get(link.url))
    .filter((link): link is ReferenceLink => link !== undefined);
}

export function buildArticleSummaryHtml(input: {
  title: string;
  sourceName: string;
  tldr: string;
  keyPoints: readonly string[];
  referenceLinks: readonly ReferenceLink[];
}): string {
  const referenceItems = input.referenceLinks
    .map(
      (link) =>
        `<li><a href="${escapeAttribute(link.url)}" rel="noreferrer">${escapeHtml(
          link.title,
        )}</a></li>`,
    )
    .join('');
  const keyPointItems = input.keyPoints.map((point) => `<li>${escapeHtml(point)}</li>`).join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${escapeHtml(input.title)} - AI TLDR</title>
</head>
<body>
  <article>
    <h1>${escapeHtml(input.title)}</h1>
    <p><strong>Source:</strong> ${escapeHtml(input.sourceName)}</p>
    <h2>TLDR</h2>
    <p>${escapeHtml(input.tldr)}</p>
    <h2>Key Points</h2>
    <ul>${keyPointItems}</ul>
    <h2>References</h2>
    <ul>${referenceItems}</ul>
  </article>
</body>
</html>`;
}

function exportFilename(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'article-summary'}.html`;
}

export function articleSummaryExportFilename(summary: Pick<ArticleSummary, 'title'>): string {
  return exportFilename(summary.title);
}

export function getArticleSummary(itemId: string): ArticleSummary | null {
  const row = getDb()
    .select()
    .from(aiArticleSummaries)
    .where(eq(aiArticleSummaries.itemId, itemId))
    .get();
  return articleSummaryFromRow(row);
}

function articleItem(itemId: string) {
  return (
    getDb()
      .select({
        id: items.id,
        title: items.title,
        url: items.url,
        sourceName: sources.name,
        excerpt: items.excerpt,
      })
      .from(items)
      .innerJoin(sources, eq(items.sourceId, sources.id))
      .where(eq(items.id, itemId))
      .get() ?? null
  );
}

export async function generateArticleSummary(itemId: string): Promise<ArticleSummary> {
  const settings = getAppSettings();
  if (!settings.openAiApiKeyReady) {
    throw new Error('OpenAI API key must be configured and successfully tested first.');
  }

  const openai = getOpenAiClient();
  if (openai === null) {
    throw new Error('OpenAI API key is not configured.');
  }

  const item = articleItem(itemId);
  if (item === null) {
    throw new Error('Article item not found.');
  }

  const model = getEnv().OPENAI_MODEL;
  const runId = crypto.randomUUID();
  insertRun(runId, model);

  try {
    const article = await fetchArticleDocument(item.url, item.title);
    const sourceLink = { title: item.sourceName, url: item.url };
    const suppliedLinks = referenceLinksForHtml(sourceLink, article.referenceLinks, []);
    const allowedLinks = new Map(suppliedLinks.map((link) => [link.url, link]));
    const response = await openai.responses.create({
      model,
      input: [
        {
          role: 'system',
          content:
            'You produce concise article TLDR summaries. Use only the supplied article text and supplied reference links. Preserve URLs exactly.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            task: PROMPT_INSTRUCTIONS,
            article: {
              item_id: item.id,
              title: article.title,
              source: item.sourceName,
              url: item.url,
              feed_excerpt: item.excerpt,
              text: article.text,
            },
            supplied_reference_links: suppliedLinks,
          }),
        },
      ],
      text: {
        format: {
          type: 'json_schema',
          name: 'article_tldr_summary',
          strict: true,
          schema: aiSummaryJsonSchema,
        },
      },
    });
    const parsed = aiSummarySchema.parse(JSON.parse(response.output_text));
    const referenceLinks = referenceLinksForHtml(
      sourceLink,
      article.referenceLinks,
      aiReferencesFrom(parsed, allowedLinks),
    );
    const summaryHtml = buildArticleSummaryHtml({
      title: article.title,
      sourceName: item.sourceName,
      tldr: parsed.tldr,
      keyPoints: parsed.key_points,
      referenceLinks,
    });
    const generatedAt = new Date().toISOString();

    getDb()
      .insert(aiArticleSummaries)
      .values({
        itemId: item.id,
        runId,
        title: article.title,
        tldr: parsed.tldr,
        summaryHtml,
        referenceLinksJson: JSON.stringify(referenceLinks),
        sourceUrl: item.url,
        generatedAt,
      })
      .onConflictDoUpdate({
        target: aiArticleSummaries.itemId,
        set: {
          runId,
          title: article.title,
          tldr: parsed.tldr,
          summaryHtml,
          referenceLinksJson: JSON.stringify(referenceLinks),
          sourceUrl: item.url,
          generatedAt,
        },
      })
      .run();
    persistUsage(runId, model, response.usage);
    finishRun(runId, 'success', null);
    recordMetric('ai.article_summaries_created', SUMMARY_ITEM_COUNT, 'summaries', { model });

    return {
      itemId: item.id,
      title: article.title,
      tldr: parsed.tldr,
      summaryHtml,
      referenceLinks,
      sourceUrl: item.url,
      generatedAt,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown article summary error';
    const safeMessage = isProviderError(error) ? OPENAI_SUMMARY_FAILURE_MESSAGE : message;
    finishRun(runId, 'failed', safeMessage);
    throw new Error(safeMessage);
  }
}
