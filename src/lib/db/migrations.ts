import { getSqlite } from '@/lib/db/client';

type Migration = {
  id: string;
  sql: string;
  schemaAlreadyApplied?: (sqlite: ReturnType<typeof getSqlite>) => boolean;
  disableForeignKeys?: boolean;
};

const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

function quotedIdentifier(identifier: string): string {
  if (!IDENTIFIER_PATTERN.test(identifier)) {
    throw new Error(`Invalid SQLite identifier: ${identifier}`);
  }

  return `"${identifier}"`;
}

function rowName(value: unknown): string | null {
  if (value === null || typeof value !== 'object' || !('name' in value)) {
    return null;
  }

  const name = (value as { name: unknown }).name;
  return typeof name === 'string' ? name : null;
}

function tableExists(sqlite: ReturnType<typeof getSqlite>, tableName: string): boolean {
  return (
    sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(tableName) !== undefined
  );
}

function columnExists(
  sqlite: ReturnType<typeof getSqlite>,
  tableName: string,
  columnName: string,
): boolean {
  return sqlite
    .prepare(`PRAGMA table_info(${quotedIdentifier(tableName)})`)
    .all()
    .some((row) => rowName(row) === columnName);
}

function tableSql(sqlite: ReturnType<typeof getSqlite>, tableName: string): string | null {
  const row = sqlite
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName);
  if (row === null || typeof row !== 'object' || !('sql' in row)) {
    return null;
  }

  return typeof (row as { sql: unknown }).sql === 'string' ? (row as { sql: string }).sql : null;
}

function sourceKindCheckSupportsResearchAdapters(sqlite: ReturnType<typeof getSqlite>): boolean {
  const sql = tableSql(sqlite, 'sources');
  return sql?.includes("'biorxiv'") === true && sql.includes("'reddit'") === false;
}

function recordMigration(sqlite: ReturnType<typeof getSqlite>, migrationId: string, now: string) {
  sqlite.prepare('INSERT INTO migrations (id, applied_at) VALUES (?, ?)').run(migrationId, now);
}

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
        kind TEXT NOT NULL CHECK (kind IN ('rss', 'atom', 'arxiv', 'biorxiv', 'medrxiv')),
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
    id: '002_ai_usage_prompt_versions',
    sql: `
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

      CREATE INDEX IF NOT EXISTS ai_usage_events_run_id_idx ON ai_usage_events(run_id);
    `,
  },
  {
    id: '003_management_reliability',
    schemaAlreadyApplied: (sqlite) =>
      columnExists(sqlite, 'sources', 'is_user_managed') &&
      tableExists(sqlite, 'favorite_lists') &&
      tableExists(sqlite, 'backup_runs'),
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
    id: '005_operations_completion',
    sql: `
      CREATE TABLE IF NOT EXISTS source_quality_snapshots (
        source_id TEXT PRIMARY KEY REFERENCES sources(id) ON DELETE CASCADE,
        quality_score INTEGER NOT NULL,
        stale_score INTEGER NOT NULL,
        recommendation TEXT NOT NULL CHECK (recommendation IN ('keep', 'watch', 'pause', 'review')),
        reason TEXT NOT NULL,
        computed_at TEXT NOT NULL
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
      CREATE INDEX IF NOT EXISTS restore_runs_started_at_idx ON restore_runs(started_at);
      CREATE INDEX IF NOT EXISTS app_metrics_name_recorded_at_idx ON app_metrics(name, recorded_at);
      CREATE INDEX IF NOT EXISTS source_suggestions_status_idx ON source_suggestions(status);
    `,
  },
  {
    id: '006_app_settings',
    sql: `
      CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
  },
  {
    id: '007_ai_article_summaries',
    sql: `
      CREATE TABLE IF NOT EXISTS ai_article_summaries (
        item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
        run_id TEXT NOT NULL REFERENCES ai_runs(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        tldr TEXT NOT NULL,
        summary_html TEXT NOT NULL,
        reference_links_json TEXT NOT NULL,
        source_url TEXT NOT NULL,
        generated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS ai_article_summaries_generated_at_idx ON ai_article_summaries(generated_at);
    `,
  },
  {
    id: '008_weekly_source_scans',
    schemaAlreadyApplied: (sqlite) =>
      tableExists(sqlite, 'source_scan_runs') &&
      columnExists(sqlite, 'source_suggestions', 'validation_status'),
    sql: `
      CREATE TABLE IF NOT EXISTS source_scan_runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        finished_at TEXT,
        status TEXT NOT NULL CHECK (status IN ('running', 'success', 'failed', 'skipped')),
        model TEXT NOT NULL,
        reasoning_effort TEXT NOT NULL,
        candidates_found INTEGER NOT NULL,
        suggestions_created INTEGER NOT NULL,
        sources_removed INTEGER NOT NULL DEFAULT 0,
        error_message TEXT
      );

      ALTER TABLE source_suggestions ADD COLUMN scan_run_id TEXT;
      ALTER TABLE source_suggestions ADD COLUMN evidence_url TEXT;
      ALTER TABLE source_suggestions ADD COLUMN validation_status TEXT NOT NULL DEFAULT 'untested' CHECK (validation_status IN ('untested', 'success', 'failed'));
      ALTER TABLE source_suggestions ADD COLUMN validation_error TEXT;
      ALTER TABLE source_suggestions ADD COLUMN verified_at TEXT;

      CREATE INDEX IF NOT EXISTS source_scan_runs_started_at_idx ON source_scan_runs(started_at);
      CREATE INDEX IF NOT EXISTS source_suggestions_validation_status_idx ON source_suggestions(validation_status);
    `,
  },
  {
    id: '009_source_scan_removals',
    schemaAlreadyApplied: (sqlite) => columnExists(sqlite, 'source_scan_runs', 'sources_removed'),
    sql: `
      ALTER TABLE source_scan_runs ADD COLUMN sources_removed INTEGER NOT NULL DEFAULT 0;
    `,
  },
  {
    id: '010_research_source_kinds',
    schemaAlreadyApplied: sourceKindCheckSupportsResearchAdapters,
    disableForeignKeys: true,
    sql: `
      CREATE TABLE sources_new (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL UNIQUE,
        homepage_url TEXT,
        kind TEXT NOT NULL CHECK (kind IN ('rss', 'atom', 'arxiv', 'biorxiv', 'medrxiv')),
        description TEXT NOT NULL,
        is_enabled INTEGER NOT NULL CHECK (is_enabled IN (0, 1)),
        is_user_managed INTEGER NOT NULL DEFAULT 0 CHECK (is_user_managed IN (0, 1)),
        cooldown_until TEXT,
        last_tested_at TEXT,
        last_test_status TEXT NOT NULL DEFAULT 'never' CHECK (last_test_status IN ('never', 'success', 'failed')),
        last_test_error TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      INSERT INTO sources_new (
        id,
        name,
        url,
        homepage_url,
        kind,
        description,
        is_enabled,
        is_user_managed,
        cooldown_until,
        last_tested_at,
        last_test_status,
        last_test_error,
        created_at,
        updated_at
      )
      SELECT
        id,
        name,
        url,
        homepage_url,
        CASE
          WHEN kind IN ('rss', 'atom', 'arxiv', 'biorxiv', 'medrxiv') THEN kind
          ELSE 'rss'
        END,
        description,
        is_enabled,
        is_user_managed,
        cooldown_until,
        last_tested_at,
        last_test_status,
        last_test_error,
        created_at,
        updated_at
      FROM sources;

      DROP TABLE sources;
      ALTER TABLE sources_new RENAME TO sources;

      CREATE UNIQUE INDEX IF NOT EXISTS sources_url_unique ON sources(url);
      CREATE INDEX IF NOT EXISTS sources_enabled_idx ON sources(is_enabled);
      CREATE INDEX IF NOT EXISTS sources_cooldown_until_idx ON sources(cooldown_until);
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

    if (migration.schemaAlreadyApplied?.(sqlite) === true) {
      recordMigration(sqlite, migration.id, now);
      continue;
    }

    if (migration.disableForeignKeys === true) {
      sqlite.pragma('foreign_keys = OFF');
    }

    try {
      sqlite.transaction(() => {
        sqlite.exec(migration.sql);
        recordMigration(sqlite, migration.id, now);
      })();
    } finally {
      if (migration.disableForeignKeys === true) {
        sqlite.pragma('foreign_keys = ON');
      }
    }
  }
}
