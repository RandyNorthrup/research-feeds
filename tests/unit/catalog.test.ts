import { describe, expect, it } from 'vitest';

import { groupPillarsByCategory, PILLARS } from '@/lib/pillars/catalog';
import { PILLAR_CATEGORIES } from '@/lib/pillars/types';
import { SEED_SOURCES } from '@/lib/sources/catalog';

const MIN_EXPECTED_PILLARS = 30;
const MIN_SOURCES_PER_PILLAR = 3;
const MIN_OFFICIAL_SOURCE_COUNT = 70;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALLOWED_SOURCE_KINDS = new Set(['rss', 'atom', 'arxiv', 'biorxiv', 'medrxiv']);
const FORBIDDEN_NON_OFFICIAL_HOSTS = [
  'reddit.com',
  'bsky.app',
  'news.ycombinator.com',
  'youtube.com',
  'techcrunch.com',
  'theverge.com',
  'engadget.com',
  'wired.com',
  'bbc.co.uk',
  'npr.org',
];

describe('pillar catalog', () => {
  it('provides a broad catalog', () => {
    expect(PILLARS.length).toBeGreaterThanOrEqual(MIN_EXPECTED_PILLARS);
  });

  it('uses unique, kebab-case slugs', () => {
    const slugs = PILLARS.map((pillar) => pillar.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(SLUG_PATTERN);
    }
  });

  it('only references known categories', () => {
    const known = new Set<string>(PILLAR_CATEGORIES);
    for (const pillar of PILLARS) {
      expect(known.has(pillar.category)).toBe(true);
    }
  });

  it('gives every pillar a name, description and lower-cased keywords', () => {
    for (const pillar of PILLARS) {
      expect(pillar.name.length).toBeGreaterThan(0);
      expect(pillar.description.length).toBeGreaterThan(0);
      expect(pillar.keywords.length).toBeGreaterThan(0);
      for (const keyword of pillar.keywords) {
        expect(keyword).toBe(keyword.toLowerCase());
      }
    }
  });

  it('groups in canonical category order and partitions every pillar', () => {
    const groups = groupPillarsByCategory();
    const order = groups.map((group) => group.category);
    const expectedOrder = PILLAR_CATEGORIES.filter((category) =>
      PILLARS.some((pillar) => pillar.category === category),
    );
    expect(order).toEqual([...expectedOrder]);
    expect(groups.flatMap((group) => group.pillars).length).toBe(PILLARS.length);
  });

  it('has broad seeded source coverage for every pillar', () => {
    for (const pillar of PILLARS) {
      const sourceCount = SEED_SOURCES.filter((source) =>
        source.pillarSlugs.includes(pillar.slug),
      ).length;
      expect(sourceCount, pillar.slug).toBeGreaterThanOrEqual(MIN_SOURCES_PER_PILLAR);
    }
  });

  it('uses official publication source coverage for every pillar', () => {
    expect(SEED_SOURCES.length).toBeGreaterThanOrEqual(MIN_OFFICIAL_SOURCE_COUNT);

    for (const pillar of PILLARS) {
      const sourceCount = SEED_SOURCES.filter((source) =>
        source.pillarSlugs.includes(pillar.slug),
      ).length;
      expect(sourceCount, pillar.slug).toBeGreaterThanOrEqual(MIN_SOURCES_PER_PILLAR);
    }
  });

  it('excludes social, consumer, and generic public-news sources', () => {
    for (const source of SEED_SOURCES) {
      const hostname = new URL(source.url).hostname.toLowerCase();
      expect(ALLOWED_SOURCE_KINDS.has(source.kind), source.id).toBe(true);
      expect(source.id, source.id).not.toMatch(/reddit|bluesky|hacker-news|youtube/);
      expect(source.name, source.id).not.toMatch(/reddit|bluesky|hacker news|youtube/i);
      expect(
        FORBIDDEN_NON_OFFICIAL_HOSTS.some(
          (forbiddenHost) => hostname === forbiddenHost || hostname.endsWith(`.${forbiddenHost}`),
        ),
        source.id,
      ).toBe(false);
    }
  });

  it('keeps seeded source IDs unique', () => {
    const ids = SEED_SOURCES.map((source) => source.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only maps seeded sources to known pillar slugs', () => {
    const knownSlugs = new Set(PILLARS.map((pillar) => pillar.slug));
    for (const source of SEED_SOURCES) {
      for (const pillarSlug of source.pillarSlugs) {
        expect(knownSlugs.has(pillarSlug), `${source.id}:${pillarSlug}`).toBe(true);
      }
    }
  });

  it('keeps seeded source URLs unique', () => {
    const urls = SEED_SOURCES.map((source) => source.url);
    expect(new Set(urls).size).toBe(urls.length);
  });
});
