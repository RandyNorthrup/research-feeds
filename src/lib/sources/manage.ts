import crypto from 'node:crypto';

import { eq } from 'drizzle-orm';
import { XMLBuilder, XMLParser } from 'fast-xml-parser';

import { getDb } from '@/lib/db/client';
import { sourceHealth, sourcePillars, sources } from '@/lib/db/schema';
import { fetchFeedSource } from '@/lib/ingestion/feed-adapter';
import { PILLARS } from '@/lib/pillars/catalog';
import type { PillarSlug } from '@/lib/pillars/types';
import type { SourceKind } from '@/lib/sources/catalog';
import { seedSources } from '@/lib/sources/seed';
import { validatePublicFeedUrl } from '@/lib/sources/validation';

const DEFAULT_DESCRIPTION = 'Owner-managed public feed.';
const DEFAULT_SOURCE_KIND: SourceKind = 'rss';
const FEED_TEST_ITEM_LIMIT = 30;
const MAX_SOURCE_NAME_LENGTH = 120;
const MAX_SOURCE_DESCRIPTION_LENGTH = 300;
const EMPTY_COUNT = 0;
const XML_ATTRIBUTE_PREFIX = '';

type SourceInput = {
  name: string;
  url: string;
  homepageUrl?: string | null;
  description?: string | null;
  pillarSlugs: readonly string[];
};

export type SourceMutationSummary = {
  status: 'success' | 'failed';
  message: string;
};

export type SourceTestSummary = {
  status: 'success' | 'failed';
  itemCount: number;
  message: string;
};

type OpmlOutline = {
  text?: string;
  title?: string;
  xmlUrl?: string;
  htmlUrl?: string;
  outline?: OpmlOutline | OpmlOutline[];
};

function normalizeText(value: string, fallback: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length === 0) {
    return fallback;
  }

  return normalized.slice(0, maxLength);
}

function validPillarSlugs(slugs: readonly string[]): readonly PillarSlug[] {
  const known = new Set(PILLARS.map((pillar) => pillar.slug));
  const unique = Array.from(new Set(slugs));
  const filtered = unique.filter((slug): slug is PillarSlug => known.has(slug));
  if (filtered.length > 0) {
    return filtered;
  }

  return ['software-engineering'];
}

function inferSourceKind(url: URL): SourceKind {
  const hostname = url.hostname.toLowerCase();
  if (hostname.includes('reddit.com') && url.pathname.endsWith('.rss')) {
    return 'reddit';
  }

  if (hostname === 'bsky.app' && url.pathname.endsWith('/rss')) {
    return 'bluesky';
  }

  if (hostname === 'rss.arxiv.org') {
    return 'arxiv';
  }

  if (hostname.includes('youtube.com')) {
    return 'youtube';
  }

  if (hostname.includes('github.com')) {
    return 'github';
  }

  if (hostname === 'news.ycombinator.com') {
    return 'hacker-news';
  }

  return url.pathname.endsWith('.atom') ? 'atom' : DEFAULT_SOURCE_KIND;
}

function replaceSourcePillars(sourceId: string, pillarSlugs: readonly string[]): void {
  const db = getDb();
  db.delete(sourcePillars).where(eq(sourcePillars.sourceId, sourceId)).run();

  for (const pillarSlug of pillarSlugs) {
    db.insert(sourcePillars).values({ sourceId, pillarSlug }).onConflictDoNothing().run();
  }
}

export function upsertOwnerSource(input: SourceInput): SourceMutationSummary {
  seedSources();
  const parsedUrl = validatePublicFeedUrl(input.url);
  const now = new Date().toISOString();
  const url = parsedUrl.toString();
  const name = normalizeText(input.name, parsedUrl.hostname, MAX_SOURCE_NAME_LENGTH);
  const description = normalizeText(
    input.description ?? '',
    DEFAULT_DESCRIPTION,
    MAX_SOURCE_DESCRIPTION_LENGTH,
  );
  const pillarSlugs = validPillarSlugs(input.pillarSlugs);
  const existing = getDb()
    .select({ id: sources.id })
    .from(sources)
    .where(eq(sources.url, url))
    .get();
  const sourceId = existing?.id ?? crypto.randomUUID();

  getDb()
    .insert(sources)
    .values({
      id: sourceId,
      name,
      url,
      homepageUrl: input.homepageUrl ?? null,
      kind: inferSourceKind(parsedUrl),
      description,
      isEnabled: true,
      isUserManaged: true,
      cooldownUntil: null,
      lastTestedAt: null,
      lastTestStatus: 'never',
      lastTestError: null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: sources.url,
      set: {
        name,
        homepageUrl: input.homepageUrl ?? null,
        kind: inferSourceKind(parsedUrl),
        description,
        isEnabled: true,
        isUserManaged: true,
        updatedAt: now,
      },
    })
    .run();

  replaceSourcePillars(sourceId, pillarSlugs);
  getDb()
    .insert(sourceHealth)
    .values({
      sourceId,
      lastFetchedAt: null,
      lastSuccessAt: null,
      lastStatus: 'never',
      lastError: null,
      consecutiveFailures: EMPTY_COUNT,
      itemsSeen: EMPTY_COUNT,
    })
    .onConflictDoNothing()
    .run();

  return { status: 'success', message: `Saved source: ${name}` };
}

export function setSourceEnabled(sourceId: string, isEnabled: boolean): SourceMutationSummary {
  seedSources();
  const result = getDb()
    .update(sources)
    .set({ isEnabled, updatedAt: new Date().toISOString() })
    .where(eq(sources.id, sourceId))
    .run();

  return result.changes > 0
    ? { status: 'success', message: isEnabled ? 'Source enabled.' : 'Source disabled.' }
    : { status: 'failed', message: 'Source not found.' };
}

export function removeOwnerSource(sourceId: string): SourceMutationSummary {
  seedSources();
  const existing = getDb()
    .select({ isUserManaged: sources.isUserManaged })
    .from(sources)
    .where(eq(sources.id, sourceId))
    .get();

  if (existing === undefined) {
    return { status: 'failed', message: 'Source not found.' };
  }

  if (!existing.isUserManaged) {
    return setSourceEnabled(sourceId, false);
  }

  getDb().delete(sources).where(eq(sources.id, sourceId)).run();
  return { status: 'success', message: 'Source removed.' };
}

export async function testSource(sourceId: string): Promise<SourceTestSummary> {
  seedSources();
  const row = getDb()
    .select({
      id: sources.id,
      name: sources.name,
      url: sources.url,
      kind: sources.kind,
      pillarSlug: sourcePillars.pillarSlug,
    })
    .from(sources)
    .leftJoin(sourcePillars, eq(sources.id, sourcePillars.sourceId))
    .where(eq(sources.id, sourceId))
    .all();

  if (row.length === 0) {
    return { status: 'failed', itemCount: EMPTY_COUNT, message: 'Source not found.' };
  }

  const first = row[0];
  if (first === undefined) {
    return { status: 'failed', itemCount: EMPTY_COUNT, message: 'Source not found.' };
  }

  const now = new Date().toISOString();
  const pillarSlugs = row
    .map((entry) => entry.pillarSlug)
    .filter((slug): slug is string => slug !== null);

  try {
    const items = await fetchFeedSource({
      id: first.id,
      name: first.name,
      url: first.url,
      kind: first.kind,
      pillarSlugs,
    });
    const itemCount = Math.min(items.length, FEED_TEST_ITEM_LIMIT);
    getDb()
      .update(sources)
      .set({
        lastTestedAt: now,
        lastTestStatus: 'success',
        lastTestError: null,
        cooldownUntil: null,
        updatedAt: now,
      })
      .where(eq(sources.id, sourceId))
      .run();
    return { status: 'success', itemCount, message: `Source test fetched ${itemCount} items.` };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown source test error';
    getDb()
      .update(sources)
      .set({
        lastTestedAt: now,
        lastTestStatus: 'failed',
        lastTestError: message,
        updatedAt: now,
      })
      .where(eq(sources.id, sourceId))
      .run();
    return { status: 'failed', itemCount: EMPTY_COUNT, message };
  }
}

function outlineArray(value: OpmlOutline | OpmlOutline[] | undefined): readonly OpmlOutline[] {
  if (value === undefined) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function collectOutlines(outline: OpmlOutline | OpmlOutline[] | undefined): readonly OpmlOutline[] {
  const collected: OpmlOutline[] = [];
  for (const entry of outlineArray(outline)) {
    collected.push(entry);
    collected.push(...collectOutlines(entry.outline));
  }

  return collected;
}

export function importOpml(opml: string, pillarSlugs: readonly string[]): SourceMutationSummary {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: XML_ATTRIBUTE_PREFIX,
  });
  const parsed = parser.parse(opml) as {
    opml?: { body?: { outline?: OpmlOutline | OpmlOutline[] } };
  };
  const outlines = collectOutlines(parsed.opml?.body?.outline);
  let imported = EMPTY_COUNT;
  let failed = EMPTY_COUNT;

  for (const outline of outlines) {
    if (typeof outline.xmlUrl !== 'string') {
      continue;
    }

    try {
      upsertOwnerSource({
        name: outline.title ?? outline.text ?? outline.xmlUrl,
        url: outline.xmlUrl,
        homepageUrl: outline.htmlUrl ?? null,
        description: DEFAULT_DESCRIPTION,
        pillarSlugs,
      });
      imported += 1;
    } catch {
      failed += 1;
    }
  }

  return imported > 0
    ? {
        status: 'success',
        message:
          failed === EMPTY_COUNT
            ? `Imported ${imported} sources from OPML.`
            : `Imported ${imported} sources from OPML; skipped ${failed}.`,
      }
    : { status: 'failed', message: 'No feed URLs found in OPML.' };
}

export function exportOpml(): string {
  seedSources();
  const rows = getDb()
    .select({
      name: sources.name,
      url: sources.url,
      homepageUrl: sources.homepageUrl,
      isEnabled: sources.isEnabled,
    })
    .from(sources)
    .where(eq(sources.isEnabled, true))
    .all();
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    attributeNamePrefix: XML_ATTRIBUTE_PREFIX,
    format: true,
  });

  return builder.build({
    '?xml': { version: '1.0', encoding: 'UTF-8' },
    opml: {
      version: '2.0',
      head: {
        title: 'In The Know Sources',
      },
      body: {
        outline: rows.map((source) => ({
          text: source.name,
          title: source.name,
          type: 'rss',
          xmlUrl: source.url,
          htmlUrl: source.homepageUrl ?? source.url,
        })),
      },
    },
  });
}
