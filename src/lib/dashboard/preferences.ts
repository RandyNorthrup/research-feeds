import crypto from 'node:crypto';

import { desc, eq } from 'drizzle-orm';

import { getDb, getSqlite } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { favoriteListPillars, favoriteLists, muteRules } from '@/lib/db/schema';
import { PILLARS } from '@/lib/pillars/catalog';
import type { PillarSlug } from '@/lib/pillars/types';

const DEFAULT_FAVORITE_NAME = 'Favorite pillars';
const MAX_FAVORITE_NAME_LENGTH = 80;
const MAX_FAVORITE_DESCRIPTION_LENGTH = 240;
const MAX_MUTE_TERM_LENGTH = 80;
const EMPTY_COUNT = 0;

export type PreferenceMutationSummary = {
  status: 'success' | 'failed';
  message: string;
};

export type FavoriteListSummary = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  pillarSlugs: readonly string[];
};

export type MuteRuleSummary = {
  id: string;
  term: string;
  isEnabled: boolean;
};

function normalizeText(value: string, fallback: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  return (normalized.length === 0 ? fallback : normalized).slice(0, maxLength);
}

function ensurePreferenceSchema(): void {
  runMigrations();
}

function normalizeDescription(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  const normalized = value.trim().replace(/\s+/g, ' ');
  return normalized.length === 0 ? null : normalized.slice(0, MAX_FAVORITE_DESCRIPTION_LENGTH);
}

function validPillarSlugs(rawSlugs: readonly string[]): readonly PillarSlug[] {
  const known = new Set(PILLARS.map((pillar) => pillar.slug));
  return Array.from(new Set(rawSlugs)).filter((slug): slug is PillarSlug => known.has(slug));
}

function replaceFavoriteListPillars(listId: string, pillarSlugs: readonly string[]): void {
  const db = getDb();
  db.delete(favoriteListPillars).where(eq(favoriteListPillars.favoriteListId, listId)).run();

  for (const pillarSlug of pillarSlugs) {
    db.insert(favoriteListPillars)
      .values({ favoriteListId: listId, pillarSlug })
      .onConflictDoNothing()
      .run();
  }
}

export function saveFavoriteList(input: {
  name: string;
  description?: string | null;
  pillarSlugs: readonly string[];
  makeActive?: boolean;
}): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const pillarSlugs = validPillarSlugs(input.pillarSlugs);
  if (pillarSlugs.length === EMPTY_COUNT) {
    return { status: 'failed', message: 'Choose at least one pillar.' };
  }

  const listId = crypto.randomUUID();
  const now = new Date().toISOString();
  const makeActive = input.makeActive !== false;
  const name = normalizeText(input.name, DEFAULT_FAVORITE_NAME, MAX_FAVORITE_NAME_LENGTH);
  const description = normalizeDescription(input.description ?? null);

  getSqlite().transaction(() => {
    if (makeActive) {
      getDb().update(favoriteLists).set({ isActive: false, updatedAt: now }).run();
    }

    getDb()
      .insert(favoriteLists)
      .values({
        id: listId,
        name,
        description,
        isActive: makeActive,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    replaceFavoriteListPillars(listId, pillarSlugs);
  })();

  return { status: 'success', message: `Saved favorite list: ${name}` };
}

export function activateFavoriteList(listId: string): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const now = new Date().toISOString();
  const existing = getDb()
    .select({ id: favoriteLists.id })
    .from(favoriteLists)
    .where(eq(favoriteLists.id, listId))
    .get();

  if (existing === undefined) {
    return { status: 'failed', message: 'Favorite list not found.' };
  }

  getSqlite().transaction(() => {
    getDb().update(favoriteLists).set({ isActive: false, updatedAt: now }).run();
    getDb()
      .update(favoriteLists)
      .set({ isActive: true, updatedAt: now })
      .where(eq(favoriteLists.id, listId))
      .run();
  })();

  return { status: 'success', message: 'Favorite list activated.' };
}

export function deleteFavoriteList(listId: string): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const result = getDb().delete(favoriteLists).where(eq(favoriteLists.id, listId)).run();
  return result.changes > EMPTY_COUNT
    ? { status: 'success', message: 'Favorite list deleted.' }
    : { status: 'failed', message: 'Favorite list not found.' };
}

export function listFavoriteLists(): readonly FavoriteListSummary[] {
  ensurePreferenceSchema();
  const rows = getDb()
    .select({
      id: favoriteLists.id,
      name: favoriteLists.name,
      description: favoriteLists.description,
      isActive: favoriteLists.isActive,
      pillarSlug: favoriteListPillars.pillarSlug,
    })
    .from(favoriteLists)
    .leftJoin(favoriteListPillars, eq(favoriteLists.id, favoriteListPillars.favoriteListId))
    .orderBy(desc(favoriteLists.updatedAt))
    .all();

  const byId = new Map<string, FavoriteListSummary>();
  for (const row of rows) {
    const existing = byId.get(row.id);
    if (existing === undefined) {
      byId.set(row.id, {
        id: row.id,
        name: row.name,
        description: row.description,
        isActive: row.isActive,
        pillarSlugs: row.pillarSlug === null ? [] : [row.pillarSlug],
      });
      continue;
    }

    if (row.pillarSlug !== null) {
      byId.set(row.id, {
        ...existing,
        pillarSlugs: [...existing.pillarSlugs, row.pillarSlug],
      });
    }
  }

  return Array.from(byId.values());
}

export function getActiveFavoritePillars(): readonly string[] | null {
  ensurePreferenceSchema();
  const active = getDb()
    .select({ id: favoriteLists.id })
    .from(favoriteLists)
    .where(eq(favoriteLists.isActive, true))
    .orderBy(desc(favoriteLists.updatedAt))
    .limit(1)
    .get();

  if (active === undefined) {
    return null;
  }

  return getDb()
    .select({ pillarSlug: favoriteListPillars.pillarSlug })
    .from(favoriteListPillars)
    .where(eq(favoriteListPillars.favoriteListId, active.id))
    .all()
    .map((row) => row.pillarSlug);
}

export function addMuteRule(term: string): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const normalized = normalizeText(term, '', MAX_MUTE_TERM_LENGTH).toLowerCase();
  if (normalized.length === EMPTY_COUNT) {
    return { status: 'failed', message: 'Mute term is empty.' };
  }

  const existing = getDb()
    .select({ id: muteRules.id })
    .from(muteRules)
    .where(eq(muteRules.term, normalized))
    .get();
  const now = new Date().toISOString();

  if (existing !== undefined) {
    getDb()
      .update(muteRules)
      .set({ isEnabled: true, updatedAt: now })
      .where(eq(muteRules.id, existing.id))
      .run();
    return { status: 'success', message: `Mute rule re-enabled: ${normalized}` };
  }

  getDb()
    .insert(muteRules)
    .values({
      id: crypto.randomUUID(),
      term: normalized,
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    })
    .run();

  return { status: 'success', message: `Mute rule added: ${normalized}` };
}

export function setMuteRuleEnabled(ruleId: string, isEnabled: boolean): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const result = getDb()
    .update(muteRules)
    .set({ isEnabled, updatedAt: new Date().toISOString() })
    .where(eq(muteRules.id, ruleId))
    .run();

  return result.changes > EMPTY_COUNT
    ? { status: 'success', message: isEnabled ? 'Mute rule enabled.' : 'Mute rule disabled.' }
    : { status: 'failed', message: 'Mute rule not found.' };
}

export function deleteMuteRule(ruleId: string): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const result = getDb().delete(muteRules).where(eq(muteRules.id, ruleId)).run();
  return result.changes > EMPTY_COUNT
    ? { status: 'success', message: 'Mute rule deleted.' }
    : { status: 'failed', message: 'Mute rule not found.' };
}

export function listMuteRules(): readonly MuteRuleSummary[] {
  ensurePreferenceSchema();
  return getDb()
    .select({
      id: muteRules.id,
      term: muteRules.term,
      isEnabled: muteRules.isEnabled,
    })
    .from(muteRules)
    .orderBy(desc(muteRules.updatedAt))
    .all();
}

export function enabledMuteTerms(): readonly string[] {
  ensurePreferenceSchema();
  return getDb()
    .select({ term: muteRules.term })
    .from(muteRules)
    .where(eq(muteRules.isEnabled, true))
    .all()
    .map((row) => row.term.toLowerCase());
}
