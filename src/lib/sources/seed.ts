import { eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { sourceHealth, sourcePillars, sources } from '@/lib/db/schema';
import { PILLARS } from '@/lib/pillars/catalog';
import { SEED_SOURCES } from '@/lib/sources/catalog';
import { validateOfficialSourceUrl } from '@/lib/sources/validation';

const ENABLED_ON_SEED = true;
const INITIAL_FAILURES = 0;
const INITIAL_ITEMS_SEEN = 0;
const pillarSlugs = new Set(PILLARS.map((pillar) => pillar.slug));

export function seedSources(): void {
  runMigrations();
  const db = getDb();
  const now = new Date().toISOString();

  for (const source of SEED_SOURCES) {
    validateOfficialSourceUrl(source.url);
    for (const slug of source.pillarSlugs) {
      if (!pillarSlugs.has(slug)) {
        throw new Error(`Seed source ${source.id} references unknown pillar: ${slug}`);
      }
    }

    db.insert(sources)
      .values({
        id: source.id,
        name: source.name,
        url: source.url,
        homepageUrl: source.homepageUrl,
        kind: source.kind,
        description: source.description,
        isEnabled: ENABLED_ON_SEED,
        isUserManaged: false,
        cooldownUntil: null,
        lastTestedAt: null,
        lastTestStatus: 'never',
        lastTestError: null,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: sources.id,
        set: {
          name: source.name,
          url: source.url,
          homepageUrl: source.homepageUrl,
          kind: source.kind,
          description: source.description,
          updatedAt: now,
        },
      })
      .run();

    db.delete(sourcePillars).where(eq(sourcePillars.sourceId, source.id)).run();
    for (const pillarSlug of source.pillarSlugs) {
      db.insert(sourcePillars)
        .values({ sourceId: source.id, pillarSlug })
        .onConflictDoNothing()
        .run();
    }

    db.insert(sourceHealth)
      .values({
        sourceId: source.id,
        lastFetchedAt: null,
        lastSuccessAt: null,
        lastStatus: 'never',
        lastError: null,
        consecutiveFailures: INITIAL_FAILURES,
        itemsSeen: INITIAL_ITEMS_SEEN,
      })
      .onConflictDoNothing()
      .run();
  }
}
