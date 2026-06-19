import crypto from 'node:crypto';

import { desc, eq } from 'drizzle-orm';

import { getDb, getSqlite } from '@/lib/db/client';
import { runMigrations } from '@/lib/db/migrations';
import { appSettings, favoriteListPillars, favoriteLists, muteRules } from '@/lib/db/schema';
import { getEnv } from '@/lib/config/env';
import { PILLARS } from '@/lib/pillars/catalog';
import type { PillarSlug } from '@/lib/pillars/types';
import {
  normalizeDailyRefreshTime,
  normalizeDailyRefreshTimeZone,
} from '@/lib/scheduler/daily-refresh';

const DEFAULT_FAVORITE_NAME = 'Favorite pillars';
const MAX_FAVORITE_NAME_LENGTH = 80;
const MAX_FAVORITE_DESCRIPTION_LENGTH = 240;
const MAX_MUTE_TERM_LENGTH = 80;
const EMPTY_COUNT = 0;
const DAILY_REFRESH_TIME_SETTING_KEY = 'daily_refresh_time';
const DAILY_REFRESH_TIME_ZONE_SETTING_KEY = 'daily_refresh_time_zone';
const KEYWORD_FALLBACK_SETTING_KEY = 'keyword_pillar_fallback_enabled';
const KEYWORD_FALLBACK_OVERRIDE_SETTING_KEY = 'keyword_pillar_fallback_override';
const OPENAI_API_KEY_SETTING_KEY = 'openai_api_key';
const OPENAI_API_KEY_TEST_STATUS_SETTING_KEY = 'openai_api_key_test_status';
const OPENAI_API_KEY_TESTED_AT_SETTING_KEY = 'openai_api_key_tested_at';
const OPENAI_API_KEY_TEST_ERROR_SETTING_KEY = 'openai_api_key_test_error';
const TRUE_SETTING_VALUE = 'true';
const FALSE_SETTING_VALUE = 'false';
const OPENAI_API_KEY_PREFIX = 'sk-';
const MIN_OPENAI_API_KEY_LENGTH = 20;
const MAX_OPENAI_API_KEY_LENGTH = 512;
const MAX_OPENAI_TEST_ERROR_LENGTH = 180;

const OPENAI_API_KEY_TEST_STATUSES = ['never', 'success', 'failed'] as const;

export type OpenAiApiKeyTestStatus = (typeof OPENAI_API_KEY_TEST_STATUSES)[number];
type KeywordPillarFallbackMode = 'automatic' | 'manual';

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

export type AppSettingsSummary = {
  dailyRefreshTime: string;
  dailyRefreshTimeZone: string;
  keywordPillarFallbackEnabled: boolean;
  keywordPillarFallbackMode: KeywordPillarFallbackMode;
  openAiApiKeyConfigured: boolean;
  openAiApiKeyStored: boolean;
  openAiApiKeyReady: boolean;
  openAiApiKeyTestStatus: OpenAiApiKeyTestStatus;
  openAiApiKeyTestedAt: string | null;
  openAiApiKeyTestError: string | null;
};

function normalizeText(value: string, fallback: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  return (normalized.length === 0 ? fallback : normalized).slice(0, maxLength);
}

function ensurePreferenceSchema(): void {
  runMigrations();
}

function booleanSettingValue(isEnabled: boolean): string {
  return isEnabled ? TRUE_SETTING_VALUE : FALSE_SETTING_VALUE;
}

function normalizeOpenAiApiKey(value: string): string {
  return value.trim();
}

function appSettingValue(key: string): string | null {
  return (
    getDb()
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, key))
      .get()?.value ?? null
  );
}

function upsertAppSetting(key: string, value: string, now = new Date().toISOString()): void {
  getDb()
    .insert(appSettings)
    .values({
      key,
      value,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value,
        updatedAt: now,
      },
    })
    .run();
}

function deleteAppSettings(keys: readonly string[]): void {
  for (const key of keys) {
    getDb().delete(appSettings).where(eq(appSettings.key, key)).run();
  }
}

function currentOpenAiApiKeyTestStatus(): OpenAiApiKeyTestStatus {
  const value = appSettingValue(OPENAI_API_KEY_TEST_STATUS_SETTING_KEY);
  return OPENAI_API_KEY_TEST_STATUSES.includes(value as OpenAiApiKeyTestStatus)
    ? (value as OpenAiApiKeyTestStatus)
    : 'never';
}

function currentDailyRefreshTime(): string {
  const storedValue = appSettingValue(DAILY_REFRESH_TIME_SETTING_KEY);
  return storedValue === null
    ? getEnv().DAILY_REFRESH_TIME
    : (normalizeDailyRefreshTime(storedValue) ?? getEnv().DAILY_REFRESH_TIME);
}

function currentDailyRefreshTimeZone(): string {
  const storedValue = appSettingValue(DAILY_REFRESH_TIME_ZONE_SETTING_KEY);
  return storedValue === null
    ? getEnv().DAILY_REFRESH_TIME_ZONE
    : (normalizeDailyRefreshTimeZone(storedValue) ?? getEnv().DAILY_REFRESH_TIME_ZONE);
}

function currentKeywordPillarFallback(openAiApiKeyConfigured: boolean): {
  enabled: boolean;
  mode: KeywordPillarFallbackMode;
} {
  const hasManualOverride =
    appSettingValue(KEYWORD_FALLBACK_OVERRIDE_SETTING_KEY) === TRUE_SETTING_VALUE;
  const storedValue = appSettingValue(KEYWORD_FALLBACK_SETTING_KEY);

  if (hasManualOverride && storedValue !== null) {
    return {
      enabled: storedValue === TRUE_SETTING_VALUE,
      mode: 'manual',
    };
  }

  return {
    enabled: !openAiApiKeyConfigured,
    mode: 'automatic',
  };
}

function isValidOpenAiApiKey(value: string): boolean {
  return (
    value.startsWith(OPENAI_API_KEY_PREFIX) &&
    value.length >= MIN_OPENAI_API_KEY_LENGTH &&
    value.length <= MAX_OPENAI_API_KEY_LENGTH &&
    !/\s/.test(value)
  );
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

export function getAppSettings(): AppSettingsSummary {
  ensurePreferenceSchema();
  const openAiApiKeyStored = appSettingValue(OPENAI_API_KEY_SETTING_KEY) !== null;
  const openAiApiKeyConfigured = openAiApiKeyStored || getEnv().OPENAI_API_KEY !== undefined;
  const openAiApiKeyTestStatus = currentOpenAiApiKeyTestStatus();
  const keywordPillarFallback = currentKeywordPillarFallback(openAiApiKeyConfigured);

  return {
    dailyRefreshTime: currentDailyRefreshTime(),
    dailyRefreshTimeZone: currentDailyRefreshTimeZone(),
    keywordPillarFallbackEnabled: keywordPillarFallback.enabled,
    keywordPillarFallbackMode: keywordPillarFallback.mode,
    openAiApiKeyConfigured,
    openAiApiKeyStored,
    openAiApiKeyReady: openAiApiKeyConfigured && openAiApiKeyTestStatus === 'success',
    openAiApiKeyTestStatus,
    openAiApiKeyTestedAt: appSettingValue(OPENAI_API_KEY_TESTED_AT_SETTING_KEY),
    openAiApiKeyTestError: appSettingValue(OPENAI_API_KEY_TEST_ERROR_SETTING_KEY),
  };
}

export function setDailyRefreshSchedule(
  rawTime: string,
  rawTimeZone: string,
): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const time = normalizeDailyRefreshTime(rawTime);
  if (time === null) {
    return { status: 'failed', message: 'Daily refresh time must use HH:MM 24-hour format.' };
  }

  const timeZone = normalizeDailyRefreshTimeZone(rawTimeZone);
  if (timeZone === null) {
    return { status: 'failed', message: 'Choose a supported time zone.' };
  }

  const now = new Date().toISOString();
  upsertAppSetting(DAILY_REFRESH_TIME_SETTING_KEY, time, now);
  upsertAppSetting(DAILY_REFRESH_TIME_ZONE_SETTING_KEY, timeZone, now);

  return { status: 'success', message: 'Daily refresh schedule saved.' };
}

export function setKeywordPillarFallbackEnabled(isEnabled: boolean): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const now = new Date().toISOString();
  upsertAppSetting(KEYWORD_FALLBACK_SETTING_KEY, booleanSettingValue(isEnabled), now);
  upsertAppSetting(KEYWORD_FALLBACK_OVERRIDE_SETTING_KEY, TRUE_SETTING_VALUE, now);

  return {
    status: 'success',
    message: isEnabled
      ? 'Keyword fallback manual override enabled.'
      : 'Keyword fallback manual override disabled.',
  };
}

export function resetKeywordPillarFallbackToAutomatic(): PreferenceMutationSummary {
  ensurePreferenceSchema();
  deleteAppSettings([KEYWORD_FALLBACK_SETTING_KEY, KEYWORD_FALLBACK_OVERRIDE_SETTING_KEY]);

  return {
    status: 'success',
    message: 'Keyword fallback automatic mode enabled.',
  };
}

export function getOpenAiApiKey(): string | null {
  ensurePreferenceSchema();
  return appSettingValue(OPENAI_API_KEY_SETTING_KEY) ?? getEnv().OPENAI_API_KEY ?? null;
}

export function saveOpenAiApiKey(rawValue: string): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const apiKey = normalizeOpenAiApiKey(rawValue);
  if (!isValidOpenAiApiKey(apiKey)) {
    return { status: 'failed', message: 'OpenAI API key is invalid.' };
  }

  getDb()
    .insert(appSettings)
    .values({
      key: OPENAI_API_KEY_SETTING_KEY,
      value: apiKey,
      updatedAt: new Date().toISOString(),
    })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: {
        value: apiKey,
        updatedAt: new Date().toISOString(),
      },
    })
    .run();

  recordOpenAiApiKeyTestResult('never', null);
  return { status: 'success', message: 'OpenAI API key saved.' };
}

export function clearStoredOpenAiApiKey(): PreferenceMutationSummary {
  ensurePreferenceSchema();
  deleteAppSettings([
    OPENAI_API_KEY_SETTING_KEY,
    OPENAI_API_KEY_TEST_STATUS_SETTING_KEY,
    OPENAI_API_KEY_TESTED_AT_SETTING_KEY,
    OPENAI_API_KEY_TEST_ERROR_SETTING_KEY,
  ]);
  return { status: 'success', message: 'Stored OpenAI API key cleared.' };
}

export function recordOpenAiApiKeyTestResult(
  status: Exclude<OpenAiApiKeyTestStatus, 'never'> | 'never',
  errorMessage: string | null,
): PreferenceMutationSummary {
  ensurePreferenceSchema();
  const now = new Date().toISOString();
  upsertAppSetting(OPENAI_API_KEY_TEST_STATUS_SETTING_KEY, status, now);
  if (status === 'never') {
    deleteAppSettings([
      OPENAI_API_KEY_TESTED_AT_SETTING_KEY,
      OPENAI_API_KEY_TEST_ERROR_SETTING_KEY,
    ]);
    return { status: 'success', message: 'OpenAI API key test status reset.' };
  }

  upsertAppSetting(OPENAI_API_KEY_TESTED_AT_SETTING_KEY, now, now);
  if (errorMessage === null) {
    deleteAppSettings([OPENAI_API_KEY_TEST_ERROR_SETTING_KEY]);
  } else {
    upsertAppSetting(
      OPENAI_API_KEY_TEST_ERROR_SETTING_KEY,
      normalizeText(errorMessage, 'OpenAI API key test failed.', MAX_OPENAI_TEST_ERROR_LENGTH),
      now,
    );
  }

  return {
    status: status === 'success' ? 'success' : 'failed',
    message:
      status === 'success' ? 'OpenAI API key tested successfully.' : 'OpenAI API key test failed.',
  };
}
