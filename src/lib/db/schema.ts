import { integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const migrations = sqliteTable('migrations', {
  id: text('id').primaryKey(),
  appliedAt: text('applied_at').notNull(),
});

export const sources = sqliteTable(
  'sources',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    url: text('url').notNull(),
    homepageUrl: text('homepage_url'),
    kind: text('kind', {
      enum: ['rss', 'atom', 'reddit', 'bluesky', 'github', 'youtube', 'arxiv', 'hacker-news'],
    }).notNull(),
    description: text('description').notNull(),
    isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull(),
    isUserManaged: integer('is_user_managed', { mode: 'boolean' }).notNull().default(false),
    cooldownUntil: text('cooldown_until'),
    lastTestedAt: text('last_tested_at'),
    lastTestStatus: text('last_test_status', { enum: ['never', 'success', 'failed'] })
      .notNull()
      .default('never'),
    lastTestError: text('last_test_error'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    urlUnique: uniqueIndex('sources_url_unique').on(table.url),
  }),
);

export const sourcePillars = sqliteTable(
  'source_pillars',
  {
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    pillarSlug: text('pillar_slug').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.sourceId, table.pillarSlug] }),
  }),
);

export const items = sqliteTable(
  'items',
  {
    id: text('id').primaryKey(),
    sourceId: text('source_id')
      .notNull()
      .references(() => sources.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    canonicalUrl: text('canonical_url').notNull(),
    author: text('author'),
    excerpt: text('excerpt').notNull(),
    publishedAt: text('published_at'),
    firstSeenAt: text('first_seen_at').notNull(),
    lastSeenAt: text('last_seen_at').notNull(),
  },
  (table) => ({
    canonicalUrlUnique: uniqueIndex('items_canonical_url_unique').on(table.canonicalUrl),
  }),
);

export const itemPillars = sqliteTable(
  'item_pillars',
  {
    itemId: text('item_id')
      .notNull()
      .references(() => items.id, { onDelete: 'cascade' }),
    pillarSlug: text('pillar_slug').notNull(),
    score: integer('score').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.itemId, table.pillarSlug] }),
  }),
);

export const ingestionRuns = sqliteTable('ingestion_runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  status: text('status', { enum: ['running', 'success', 'partial', 'failed'] }).notNull(),
  sourcesAttempted: integer('sources_attempted').notNull(),
  sourcesSucceeded: integer('sources_succeeded').notNull(),
  itemsFound: integer('items_found').notNull(),
  itemsInserted: integer('items_inserted').notNull(),
  errorMessage: text('error_message'),
});

export const sourceHealth = sqliteTable('source_health', {
  sourceId: text('source_id')
    .primaryKey()
    .references(() => sources.id, { onDelete: 'cascade' }),
  lastFetchedAt: text('last_fetched_at'),
  lastSuccessAt: text('last_success_at'),
  lastStatus: text('last_status', { enum: ['never', 'success', 'failed'] }).notNull(),
  lastError: text('last_error'),
  consecutiveFailures: integer('consecutive_failures').notNull(),
  itemsSeen: integer('items_seen').notNull(),
});

export const sourceQualitySnapshots = sqliteTable('source_quality_snapshots', {
  sourceId: text('source_id')
    .primaryKey()
    .references(() => sources.id, { onDelete: 'cascade' }),
  qualityScore: integer('quality_score').notNull(),
  staleScore: integer('stale_score').notNull(),
  recommendation: text('recommendation', {
    enum: ['keep', 'watch', 'pause', 'review'],
  }).notNull(),
  reason: text('reason').notNull(),
  computedAt: text('computed_at').notNull(),
});

export const aiRuns = sqliteTable('ai_runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  status: text('status', { enum: ['running', 'success', 'failed', 'skipped'] }).notNull(),
  model: text('model').notNull(),
  promptVersion: text('prompt_version').notNull(),
  itemsAttempted: integer('items_attempted').notNull(),
  itemsScored: integer('items_scored').notNull(),
  errorMessage: text('error_message'),
});

export const aiItemScores = sqliteTable('ai_item_scores', {
  itemId: text('item_id')
    .primaryKey()
    .references(() => items.id, { onDelete: 'cascade' }),
  runId: text('run_id')
    .notNull()
    .references(() => aiRuns.id, { onDelete: 'cascade' }),
  relevanceScore: integer('relevance_score').notNull(),
  noveltyScore: integer('novelty_score').notNull(),
  qualityScore: integer('quality_score').notNull(),
  finalScore: integer('final_score').notNull(),
  confidence: integer('confidence').notNull(),
  whyShown: text('why_shown').notNull(),
  riskFlagsJson: text('risk_flags_json').notNull(),
  pillarSlugsJson: text('pillar_slugs_json').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const aiArticleSummaries = sqliteTable('ai_article_summaries', {
  itemId: text('item_id')
    .primaryKey()
    .references(() => items.id, { onDelete: 'cascade' }),
  runId: text('run_id')
    .notNull()
    .references(() => aiRuns.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  tldr: text('tldr').notNull(),
  summaryHtml: text('summary_html').notNull(),
  referenceLinksJson: text('reference_links_json').notNull(),
  sourceUrl: text('source_url').notNull(),
  generatedAt: text('generated_at').notNull(),
});

export const aiUsageEvents = sqliteTable('ai_usage_events', {
  id: text('id').primaryKey(),
  runId: text('run_id')
    .notNull()
    .references(() => aiRuns.id, { onDelete: 'cascade' }),
  provider: text('provider').notNull(),
  model: text('model').notNull(),
  inputTokens: integer('input_tokens').notNull(),
  outputTokens: integer('output_tokens').notNull(),
  totalTokens: integer('total_tokens').notNull(),
  estimatedCostMicroUsd: integer('estimated_cost_micro_usd').notNull().default(0),
  pricingSnapshotJson: text('pricing_snapshot_json').notNull().default('{}'),
  createdAt: text('created_at').notNull(),
});

export const promptVersions = sqliteTable('prompt_versions', {
  id: text('id').primaryKey(),
  purpose: text('purpose').notNull(),
  instructions: text('instructions').notNull(),
  createdAt: text('created_at').notNull(),
});

export const favoriteLists = sqliteTable('favorite_lists', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  isActive: integer('is_active', { mode: 'boolean' }).notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const favoriteListPillars = sqliteTable(
  'favorite_list_pillars',
  {
    favoriteListId: text('favorite_list_id')
      .notNull()
      .references(() => favoriteLists.id, { onDelete: 'cascade' }),
    pillarSlug: text('pillar_slug').notNull(),
  },
  (table) => ({
    pk: primaryKey({ columns: [table.favoriteListId, table.pillarSlug] }),
  }),
);

export const muteRules = sqliteTable('mute_rules', {
  id: text('id').primaryKey(),
  term: text('term').notNull(),
  isEnabled: integer('is_enabled', { mode: 'boolean' }).notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const appSettings = sqliteTable('app_settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const backupRuns = sqliteTable('backup_runs', {
  id: text('id').primaryKey(),
  path: text('path').notNull(),
  status: text('status', { enum: ['success', 'failed'] }).notNull(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  errorMessage: text('error_message'),
});

export const restoreRuns = sqliteTable('restore_runs', {
  id: text('id').primaryKey(),
  backupPath: text('backup_path').notNull(),
  status: text('status', { enum: ['success', 'failed'] }).notNull(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at').notNull(),
  integrityCheck: text('integrity_check').notNull(),
  tableCountsJson: text('table_counts_json').notNull(),
  errorMessage: text('error_message'),
});

export const ownerFeedback = sqliteTable('owner_feedback', {
  id: text('id').primaryKey(),
  itemId: text('item_id')
    .notNull()
    .references(() => items.id, { onDelete: 'cascade' }),
  action: text('action', { enum: ['save', 'hide', 'more_like_this', 'less_like_this'] }).notNull(),
  createdAt: text('created_at').notNull(),
});

export const appMetrics = sqliteTable('app_metrics', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  value: integer('value').notNull(),
  unit: text('unit').notNull(),
  dimensionsJson: text('dimensions_json').notNull(),
  recordedAt: text('recorded_at').notNull(),
});

export const sourceSuggestions = sqliteTable('source_suggestions', {
  id: text('id').primaryKey(),
  sourceUrl: text('source_url').notNull(),
  title: text('title').notNull(),
  homepageUrl: text('homepage_url'),
  pillarSlugsJson: text('pillar_slugs_json').notNull(),
  score: integer('score').notNull(),
  reason: text('reason').notNull(),
  status: text('status', { enum: ['pending', 'approved', 'rejected'] }).notNull(),
  scanRunId: text('scan_run_id'),
  evidenceUrl: text('evidence_url'),
  validationStatus: text('validation_status', {
    enum: ['untested', 'success', 'failed'],
  })
    .notNull()
    .default('untested'),
  validationError: text('validation_error'),
  verifiedAt: text('verified_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sourceScanRuns = sqliteTable('source_scan_runs', {
  id: text('id').primaryKey(),
  startedAt: text('started_at').notNull(),
  finishedAt: text('finished_at'),
  status: text('status', { enum: ['running', 'success', 'failed', 'skipped'] }).notNull(),
  model: text('model').notNull(),
  reasoningEffort: text('reasoning_effort').notNull(),
  candidatesFound: integer('candidates_found').notNull(),
  suggestionsCreated: integer('suggestions_created').notNull(),
  sourcesRemoved: integer('sources_removed').notNull().default(0),
  errorMessage: text('error_message'),
});
