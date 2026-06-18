import { getSqlite } from '@/lib/db/client';

type Migration = {
  id: string;
  sql: string;
};

const MIGRATIONS: readonly Migration[] = [
  {
    id: '001_core_ingestion',
    sql: `
      CREATE TABLE IF NOT EXISTS migrations (
        id TEXT PRIMARY KEY,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        homepage_url TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('rss', 'atom', 'reddit', 'bluesky', 'github', 'youtube', 'arxiv', 'hacker-news')),
        description TEXT NOT NULL,
        is_enabled INTEGER NOT NULL CHECK (is_enabled IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS source_pillars (
        source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
        pillar_slug TEXT NOT NULL,
        PRIMARY KEY (source_id, pillar_slug)
      );

      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        source_id TEXT NOT NULL REFERENCES sources(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        url TEXT NOT NULL,
        canonical_url TEXT NOT NULL UNIQUE,
        author TEXT,
        excerpt TEXT NOT NULL,
        published_at TEXT,
        first_seen_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS item_pillars (
        item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        pillar_slug TEXT NOT NULL,
        score INTEGER NOT NULL,
        PRIMARY KEY (item_id, pillar_slug)
      );

      CREATE TABLE IF NOT EXISTS ingestion_runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        status TEXT NOT NULL CHECK (status IN ('running', 'success', 'partial', 'failed')),
        sources_attempted INTEGER NOT NULL,
        sources_succeeded INTEGER NOT NULL,
        items_found INTEGER NOT NULL,
        items_inserted INTEGER NOT NULL,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS source_health (
        source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
        last_fetched_at TEXT,
        last_success_at TEXT,
        last_status TEXT NOT NULL CHECK (last_status IN ('never', 'success', 'failed')),
        last_error TEXT,
        consecutive_failures INTEGER NOT NULL,
        items_seen INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed', 'skipped')),
        model TEXT NOT NULL,
        prompt_version TEXT NOT NULL,
        items_attempted INTEGER NOT NULL,
        items_scored INTEGER NOT NULL,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS ai_item_scores (
        item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
        run_id TEXT NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        relevance_score INTEGER NOT NULL,
        novelty_score INTEGER NOT NULL,
        quality_score INTEGER NOT NULL,
        final_score INTEGER NOT NULL,
        confidence INTEGER NOT NULL,
        why_shown TEXT NOT NULL,
        risk_flags_json TEXT NOT NULL,
        pillar_slugs_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_item_summaries (
        item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
        run_id TEXT NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        summary TEXT NOT NULL,
        key_points_json TEXT NOT NULL,
        content_ideas_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS owner_feedback (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        action TEXT NOT NULL CHECK (action IN ('save', 'hide', 'more_like_this', 'less_like_this')),
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS items_published_at_idx ON items(published_at);
      CREATE INDEX IF NOT EXISTS item_pillars_pillar_slug_idx ON item_pillars(pillar_slug);
      CREATE INDEX IF NOT EXISTS sources_enabled_idx ON sources(is_enabled);
    `,
  },
  {
    id: '002_ai_briefs_clusters_usage',
    sql: `
      CREATE TABLE IF NOT EXISTS ai_cluster_summaries (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        why_matters TEXT NOT NULL,
        item_ids_json TEXT NOT NULL,
        pillar_slugs_json TEXT NOT NULL,
        content_ideas_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_daily_briefs (
        run_id TEXT PRIMARY KEY REFERENCES ai_runs(id) ON DELETE CASCADE,
        generated_for_date TEXT NOT NULL,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        highlights_json TEXT NOT NULL,
        next_actions_json TEXT NOT NULL,
        content_ideas_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_usage_events (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        input_tokens INTEGER NOT NULL,
        output_tokens INTEGER NOT NULL,
        total_tokens INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS prompt_versions (
        id TEXT PRIMARY KEY,
        purpose TEXT NOT NULL,
        instructions TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS ai_cluster_summaries_run_id_idx ON ai_cluster_summaries(run_id);
      CREATE INDEX IF NOT EXISTS ai_usage_events_run_id_idx ON ai_usage_events(run_id);
    `,
  },
  {
    id: '003_management_reliability_eval',
    sql: `
      ALTER TABLE sources ADD COLUMN is_user_managed INTEGER NOT NULL DEFAULT 0 CHECK (is_user_managed IN (0, 1));
      ALTER TABLE sources ADD COLUMN cooldown_until TEXT;
      ALTER TABLE sources ADD COLUMN last_tested_at TEXT;
      ALTER TABLE sources ADD COLUMN last_test_status TEXT NOT NULL DEFAULT 'never' CHECK (last_test_status IN ('never', 'success', 'failed'));
      ALTER TABLE sources ADD COLUMN last_test_error TEXT;

      CREATE TABLE IF NOT EXISTS favorite_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        is_active INTEGER NOT NULL CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS favorite_list_pillars (
        favorite_list_id TEXT NOT NULL REFERENCES favorite_lists(id) ON DELETE CASCADE,
        pillar_slug TEXT NOT NULL,
        PRIMARY KEY (favorite_list_id, pillar_slug)
      );

      CREATE TABLE IF NOT EXISTS mute_rules (
        id TEXT PRIMARY KEY,
        term TEXT NOT NULL,
        is_enabled INTEGER NOT NULL CHECK (is_enabled IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS backup_runs (
        id TEXT PRIMARY KEY,
        path TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS ai_eval_cases (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        fixture_json TEXT NOT NULL,
        expected_json TEXT NOT NULL,
        is_enabled INTEGER NOT NULL CHECK (is_enabled IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS ai_eval_runs (
        id TEXT PRIMARY KEY,
        status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        cases_run INTEGER NOT NULL,
        cases_passed INTEGER NOT NULL,
        error_message TEXT
      );

      CREATE INDEX IF NOT EXISTS sources_cooldown_until_idx ON sources(cooldown_until);
      CREATE INDEX IF NOT EXISTS favorite_lists_active_idx ON favorite_lists(is_active);
      CREATE INDEX IF NOT EXISTS mute_rules_enabled_idx ON mute_rules(is_enabled);
    `,
  },
  {
    id: '004_ai_cost_ledger',
    sql: `
      ALTER TABLE ai_usage_events ADD COLUMN estimated_cost_micro_usd INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE ai_usage_events ADD COLUMN pricing_snapshot_json TEXT NOT NULL DEFAULT '{}';
    `,
  },
  {
    id: '005_hardening_completion',
    sql: `
      CREATE TABLE IF NOT EXISTS source_quality_snapshots (
        source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
        quality_score INTEGER NOT NULL,
        stale_score INTEGER NOT NULL,
        recommendation TEXT NOT NULL CHECK (recommendation IN ('keep', 'watch', 'pause', 'review')),
        reason TEXT NOT NULL,
        computed_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS prompt_comparisons (
        id TEXT PRIMARY KEY,
        left_prompt_version_id TEXT NOT NULL,
        right_prompt_version_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
        summary TEXT NOT NULL,
        diff_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS content_exports (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('markdown_bundle')),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS restore_runs (
        id TEXT PRIMARY KEY,
        backup_path TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('success', 'failed')),
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        integrity_check TEXT NOT NULL,
        table_counts_json TEXT NOT NULL,
        error_message TEXT
      );

      CREATE TABLE IF NOT EXISTS app_metrics (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        value INTEGER NOT NULL,
        unit TEXT NOT NULL,
        dimensions_json TEXT NOT NULL,
        recorded_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS item_embeddings (
        item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
        model TEXT NOT NULL,
        vector_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS item_similarities (
        item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        similar_item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
        score INTEGER NOT NULL,
        reason TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (item_id, similar_item_id)
      );

      CREATE TABLE IF NOT EXISTS source_suggestions (
        id TEXT PRIMARY KEY,
        source_url TEXT NOT NULL,
        title TEXT NOT NULL,
        homepage_url TEXT,
        pillar_slugs_json TEXT NOT NULL,
        score INTEGER NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS source_quality_snapshots_recommendation_idx ON source_quality_snapshots(recommendation);
      CREATE INDEX IF NOT EXISTS prompt_comparisons_created_at_idx ON prompt_comparisons(created_at);
      CREATE INDEX IF NOT EXISTS content_exports_created_at_idx ON content_exports(created_at);
      CREATE INDEX IF NOT EXISTS restore_runs_started_at_idx ON restore_runs(started_at);
      CREATE INDEX IF NOT EXISTS app_metrics_name_recorded_at_idx ON app_metrics(name, recorded_at);
      CREATE INDEX IF NOT EXISTS item_similarities_score_idx ON item_similarities(score);
      CREATE INDEX IF NOT EXISTS source_suggestions_status_idx ON source_suggestions(status);
    `,
  },
];

export function runMigrations(): void {
  const sqlite = getSqlite();
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);
  const applied = sqlite
    .prepare('SELECT id FROM migrations')
    .all()
    .map((row) => (row as { id: string }).id);
  const appliedIds = new Set(applied);
  const now = new Date().toISOString();

  for (const migration of MIGRATIONS) {
    if (appliedIds.has(migration.id)) {
      continue;
    }

    sqlite.transaction(() => {
      sqlite.exec(migration.sql);
      sqlite
        .prepare('INSERT INTO migrations (id, applied_at) VALUES (?, ?)')
        .run(migration.id, now);
    })();
  }
}
