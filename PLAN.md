# PLAN - In The Know

Current implementation, roadmap, and certification record for the local personal
curation app.

## Product

In The Know is a personal home-desktop Docker dashboard for curating public feed
content by topic pillar. It runs locally, binds to `127.0.0.1:3000` in Docker
Compose, stores data in SQLite, and has no account system.

Scheduled jobs pull public RSS/Atom-style sources, including website feeds,
Reddit `.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub
feeds, YouTube channel feeds, and other public website feeds. Each pillar has at
least three seeded public sources. OpenAI is optional and handles pillar
classification/ranking plus on-demand article TLDR summaries.

## Runtime

| Area | Current Choice |
|---|---|
| Framework | Next.js 16 App Router |
| UI | React 19 |
| Language | TypeScript 6 strict mode |
| Runtime | Node.js 24.13 in Docker; package engine `>=22.19.0` |
| Package manager | npm with lockfile v3 and exact-pinned dependencies |
| Storage | SQLite via `better-sqlite3` and Drizzle |
| Scheduling | `node-cron` worker in the same container |
| Feed parsing | `rss-parser` |
| HTML feed discovery | `cheerio` |
| OPML | `fast-xml-parser` |
| AI | OpenAI Responses API through `openai` |
| Validation | Zod |
| Quality | Prettier, ESLint, TypeScript, knip, Vitest, Playwright, Lighthouse |
| Container | Multi-stage Docker image, standalone Next server, non-root runtime user |

## Architecture

The Docker container runs two supervised Node processes:

- `web`: standalone Next.js server for the dashboard and API routes.
- `worker`: cron worker that runs scheduled ingestion; the ingest route also
  runs OpenAI pillar classification when a key has a successful test.

Both processes share the same SQLite file on the mounted data volume. SQLite uses
WAL mode and a `busy_timeout`, giving the app stable local reads and writes
without an external database service.

Main code paths:

```text
src/app                  Next.js pages and API routes
src/lib/config           environment validation and logger
src/lib/pillars          typed pillar catalog
src/lib/sources          source catalog, validation, discovery, OPML, quality
src/lib/ingestion        feed fetching, normalization, source scoring, persistence
src/lib/db               SQLite client, schema, migrations
src/lib/dashboard        dashboard queries, preferences, feedback
src/lib/ai               OpenAI pillar classification and article summaries
src/lib/maintenance      backup, restore verification, database maintenance
src/lib/metrics          runtime metric recording
src/lib/http             redirect helpers
docker                   web/worker supervisor and scheduled worker
scripts                  standalone serve, Lighthouse gate, offline restore
tests                    unit, integration, e2e, live e2e
```

## Current Capabilities

- Public feed ingestion with source seeding, owner-managed source CRUD, source
  test fetches, OPML import/export, website feed discovery, and scored source
  suggestions.
- At least three seeded public sources per pillar, with Reddit `.rss` coverage
  across the full pillar catalog and direct feeds for major public sources.
- Per-source health tracking, rate-limit/error visibility, failure cooldown,
  stale-source scoring, source-quality scoring, and bulk pause for low-quality
  sources.
- Item dedupe by canonical URL, excerpt cleanup, source-pillar assignment,
  optional keyword fallback, item retention pruning, and deterministic ranking.
- Dashboard pillar filters with collapsible categories and checkbox controls.
- Pillar selection includes Select all and Deselect all controls.
- Manual refresh, save/hide/more/less feedback, named favorite pillar lists,
  mute rules, Saved For Later tab, save-in-place without feed navigation, and
  saved-item exclusion from the main feed.
- Settings tab for source management, source suggestions, OPML, mute rules,
  OpenAI API key entry, and keyword fallback configuration.
- Status tab for source health, source quality, metrics, restore verification,
  database optimize, and source maintenance actions.
- Optional OpenAI pillar classification with schema-constrained JSON, Zod
  validation, valid pillar enums, AI score, confidence, "why shown", prompt
  records, token usage, estimated cost, daily caps, request timeout, and
  retry/backoff.
- OpenAI classification runs automatically after manual refresh and scheduled
  ingestion when the OpenAI key has a successful test recorded. Without a tested
  key, the feed uses deterministic source-pillar ranking plus the optional
  keyword fallback.
- On-demand AI article summaries with source article fetching, TLDR output,
  stored summary state, and HTML export with reference links. Summary buttons are
  shown only when an OpenAI key is configured and has a successful connection
  test recorded.
- Local SQLite backups, backup history, backup retention pruning, restore
  verification, offline restore script, database optimize/VACUUM, and runtime
  metrics.
- Nonce-based Content Security Policy for dynamic routes plus security response
  headers.
- Docker Compose localhost bind, container health check, non-root runtime user,
  and persistent data/backup volumes.

## Data Model

Active runtime tables:

- Core: `migrations`, `sources`, `source_pillars`, `items`, `item_pillars`,
  `ingestion_runs`, `source_health`.
- Dashboard: `owner_feedback`, `favorite_lists`, `favorite_list_pillars`,
  `mute_rules`, `app_settings`.
- AI curation: `ai_runs`, `ai_item_scores`, `ai_article_summaries`,
  `ai_usage_events`, `prompt_versions`.
- Operations: `backup_runs`, `restore_runs`, `source_quality_snapshots`,
  `source_suggestions`, `app_metrics`.

Migrations are app-managed SQL in `src/lib/db/migrations.ts` and run from runtime
entry points.

## Environment

All environment input is validated with Zod at startup.

| Variable | Default | Purpose |
|---|---|---|
| `NODE_ENV` | `development` | Runtime mode |
| `PORT` | `3000` | Dashboard listen port |
| `LOG_LEVEL` | `info` | JSON logger verbosity |
| `DATABASE_PATH` | `./data/in-the-know.db` | SQLite database path |
| `INGEST_CRON` | `0 * * * *` | Scheduled ingestion cadence |
| `RETENTION_DAYS` | `30` | Item retention window |
| `BACKUP_DIR` | `./backups` | SQLite backup directory |
| `BACKUP_RETENTION_DAYS` | `30` | Backup retention window |
| `OPENAI_API_KEY` | unset | Optional key; Settings can store a local key |
| `OPENAI_MODEL` | `gpt-5.4-mini` | OpenAI model used for curation and summaries |
| `AI_MAX_ITEMS_PER_RUN` | `12` | Candidate item cap per AI run |
| `AI_DAILY_ITEM_LIMIT` | `100` | Daily AI-scored item cap |
| `AI_REQUEST_TIMEOUT_MS` | `30000` | OpenAI request timeout |

## Quality Gates

| Script | Coverage |
|---|---|
| `npm run format:check` | Prettier formatting |
| `npm run lint` | ESLint, zero warnings |
| `npm run typecheck` | TypeScript strict checking |
| `npm run deadcode` | knip unused files/deps/exports |
| `npm run test:unit` | Vitest unit suite |
| `npm run test:integration` | Vitest integration suite |
| `npm run build` | Next.js standalone production build |
| `npm run security:audit` | npm audit at high severity |
| `npm run test:e2e` | Playwright production-server e2e |
| `npm run quality:lighthouse` | Lighthouse Performance, Accessibility, Best-Practices |
| `npm run quality` | format, lint, typecheck, deadcode, unit, integration, build |
| `npm run quality:ci` | quality, audit, e2e, Lighthouse |

## Certification

Latest certification on 2026-06-18:

- `npm run quality:ci`: passed.
- `npm run test:e2e:live` with `LIVE_E2E=true` and `OPENAI_API_KEY`: 2 live
  OpenAI tests passed.
- Unit suite: 8 files, 30 tests passed inside `quality:ci`.
- Integration suite: 1 file, 7 tests passed inside `quality:ci`.
- Production e2e suite: 11 tests passed, 2 live tests skipped by default inside
  `quality:ci`.
- Lighthouse: Performance 99, Accessibility 100, Best-Practices 100.
- Docker Compose build/start/health: passed on `127.0.0.1:3000`.

Docker verification target:

- `docker compose up -d --build`
- `docker compose ps`
- `GET http://127.0.0.1:3000/api/health`

## Completed Milestones

### Milestone 1 - Foundation And Quality Gates - DONE

Completed implementation:

- Next.js 16 App Router, React 19, TypeScript 6 strict mode, Node 24, npm
  exact-pinned dependencies, and committed lockfile.
- Flat ESLint, Prettier, TypeScript checking, knip, Vitest, Playwright,
  Lighthouse, `quality`, and `quality:ci`.
- Zod environment validation, structured logger, constants, typed pillar catalog,
  status page, and `/api/health`.
- Security response headers, `.env.example`, gitleaks scan, npm audit gate,
  Dockerfile, Docker Compose, and GitHub Actions.
- Project docs and agent guidance files.

Certification:

- Current `quality:ci` gate passes.

### Milestone 2 - Public Feed Ingestion And Scheduler - DONE

Completed implementation:

- SQLite client, schema, migrations, WAL mode, and DB health check.
- Public RSS/Atom feed ingestion through `rss-parser`.
- Seeded public sources for website feeds, Reddit `.rss`, Bluesky public profile
  RSS, arXiv RSS, Hacker News RSS, GitHub, YouTube, and other public website
  feeds.
- At least three seeded sources per pillar.
- Feed normalization, canonical URL dedupe, excerpt cleanup, source pillar
  assignment, optional keyword fallback, and item persistence.
- `ingestion_runs`, `source_health`, per-source error visibility,
  backoff/cooldown, 30-day retention pruning, and `/api/ingest`.
- Docker supervisor with standalone web server plus hourly cron worker.

Certification:

- Unit coverage validates URL handling, canonicalization, excerpt cleanup,
  pillar scoring, seeded source coverage, and env parsing.
- Integration coverage validates migration and seed idempotency against temp
  SQLite.

### Milestone 3 - Personal Dashboard And Feedback - DONE

Completed implementation:

- Dashboard shell with collapsible checkbox pillar filters, manual refresh,
  deterministic ranking, and source health/status views.
- Save, hide, more-like-this, and less-like-this feedback with local preference
  weighting.
- Favorite pillar lists, active favorite selection, Saved For Later tab,
  save-in-place without feed navigation, saved-item feed exclusion, and mute
  rules.
- Owner-managed source CRUD, source test fetches, enable/disable/remove
  controls, OPML import/export, website feed discovery, source suggestions,
  source-quality scoring, stale-feed recommendations, and bulk pause for
  low-quality sources.
- Settings tab, Status tab, pinned footer status bar, and current accent color
  `#0e72b5`.

Certification:

- E2E coverage validates dashboard render, tabs, settings, status, source
  creation, pillar filtering, select all/deselect all, save-for-later behavior,
  feedback controls, CSP, footer clearance, and desktop/mobile overflow
  screenshots.
- Nonce-based CSP is active through `src/proxy.ts`.

### Milestone 4 - AI Pillar Curation And Article Summaries - DONE

Completed implementation:

- OpenAI Responses API curation with schema-constrained JSON and Zod validation.
- Strict classification response schema: item IDs, scores, confidence, valid
  pillar slugs, and "why shown".
- Persisted AI scores, confidence, "why shown", pillar assignments, prompt
  version, usage events, and cost estimates.
- Local Settings form for entering or clearing an OpenAI API key; the UI never
  displays stored key material.
- OpenAI key connection testing; AI summary buttons stay hidden until a
  configured key has a successful test.
- `/api/ai/curate` route plus automatic post-ingestion curation; provider
  requests require a successful OpenAI key test.
- Manual `/api/ai/summarize` route for item-level article TLDR generation and
  `/api/ai/summarize/export` for HTML export with references.
- Provider retry/backoff, daily item cap, request timeout, and token/cost ledger.

Certification:

- Unit coverage validates accepted classification payloads, rejects non-
  classification fields, and rejects unknown pillar slugs.
- Unit coverage validates summary HTML export escaping, reference inclusion, and
  filename generation.
- Live OpenAI e2e validates curation plus article summary/export when
  `LIVE_E2E=true` and `OPENAI_API_KEY` are present.

### Milestone 5 - Hardening, Backups, And Quality Tuning - DONE

Completed implementation:

- SQLite backup creation via WAL checkpoint and `VACUUM INTO`.
- Backup history, backup retention pruning, restore verification, offline
  restore script, database optimize/VACUUM, and Docker backup volume.
- Runtime metrics, source reliability telemetry, source-quality snapshots,
  host-aware redirects, nonce CSP, and health verification.
- Docker runtime fixes for `node-cron` availability and non-root data/backup
  mount ownership.
- Lighthouse gate and e2e visual checks.

Certification:

- Current `npm run quality:ci` gate passes.
- Docker Compose build/start/health must pass on `127.0.0.1:3000`.

## Roadmap

### Milestone 6 - Curation Quality Tuning - PLANNED

- Add a local review queue for confirming or correcting AI pillar assignments.
- Feed corrected pillar decisions back into future ranking prompts without any
  remote account dependency.
- Add per-pillar quality targets and surface weak pillars in Status.
- Add local review reports for AI pillar and summary outputs.

### Milestone 7 - Source Reliability Expansion - PLANNED

- Add source freshness trend charts in Status.
- Add per-pillar source diversity checks beyond the minimum three-source floor.
- Improve source suggestion scoring with feed freshness, duplicate rate, and
  source health history.
- Add optional local OPML backup scheduling.

## Security And Operations

- Local-only design: Docker Compose binds to `127.0.0.1:3000`.
- No login or registration flow exists.
- Secrets live in ignored local env files or the local SQLite settings table.
  `.env.example` documents variable names without values.
- OpenAI curation and item summary buttons require a key from Settings or
  `OPENAI_API_KEY` with a successful key test.
- AI runs enforce named caps for items/run, daily items, request timeout,
  retry/backoff, token usage, and estimated cost.
- Public feed URLs are validated and fetched with named timeouts.
- SQLite uses WAL, `busy_timeout`, backup via `VACUUM INTO`, restore
  verification via `PRAGMA integrity_check`, and optimize/VACUUM controls.
- Offline restore command:

```bash
npm run maintenance:restore -- --backup=./backups/example.db --target=./data/in-the-know.db --replace
```

Stop the app before replacing a live SQLite database file.

## Current Known Notices

- Some Reddit `.rss` sources can return HTTP 429 during live runs. The app
  records those failures in source health and continues ingesting successful
  sources.
- The Docker/Next runtime can log a Node `[DEP0169] url.parse()` deprecation
  warning from the framework stack. It is non-blocking.
