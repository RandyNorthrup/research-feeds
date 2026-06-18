# PLAN — In The Know

Current implementation and certification record for the local personal curation app.

## Product

In The Know is a personal home-desktop Docker dashboard for curating public feed content by topic pillar. It runs locally, binds to `127.0.0.1:3000` in Docker Compose, stores data in SQLite, and has no account system.

Scheduled jobs pull public RSS/Atom-style sources, including website feeds, Reddit `.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub feeds, YouTube channel feeds, and other public website feeds. Optional OpenAI curation ranks, summarizes, clusters, briefs, and explains retrieved items. AI dashboard controls and generated AI sections are hidden unless `AI_UI_ENABLED=true`.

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
- `worker`: cron worker that runs scheduled ingestion and optional AI curation.

Both processes share the same SQLite file on the mounted data volume. SQLite uses WAL mode and a `busy_timeout`, giving the app stable single-owner reads and writes without an external database service.

Main code paths:

```text
src/app                  Next.js pages and API routes
src/lib/config           environment validation and logger
src/lib/pillars          typed pillar catalog
src/lib/sources          source catalog, validation, discovery, OPML, quality
src/lib/ingestion        feed fetching, normalization, scoring, persistence
src/lib/db               SQLite client, schema, migrations
src/lib/dashboard        dashboard queries, preferences, feedback
src/lib/ai               OpenAI curation, evals, prompt tools, similarity
src/lib/maintenance      backup, restore verification, database maintenance
src/lib/metrics          runtime metric recording
src/lib/http             redirect helpers
docker                   web/worker supervisor and scheduled worker
scripts                  standalone serve, Lighthouse gate, offline restore
tests                    unit, integration, e2e, live e2e
```

## Current Capabilities

- Public feed ingestion with source seeding, owner-managed source CRUD, source test fetches, OPML import/export, website feed discovery, and scored source suggestions.
- Per-source health tracking, rate-limit/error visibility, failure cooldown, stale-source scoring, source-quality scoring, and bulk pause for low-quality sources.
- Item dedupe by canonical URL, excerpt cleanup, keyword pillar scoring, item retention pruning, and deterministic ranking.
- Dashboard pillar filters, manual refresh, source health, save/hide/more/less feedback, named favorite pillar lists, mute rules, Saved For Later tab, save-in-place without feed navigation, saved-item feed exclusion, and deterministic ranking by default.
- Optional OpenAI curation with schema-constrained JSON, Zod validation, AI scores, summaries, key points, confidence, risk flags, "why shown", story clusters, daily briefs, and private content ideas.
- AI dashboard controls, generated summaries, story clusters, daily briefs, review tools, similarity panels, eval panels, and content exports are visible only when `AI_UI_ENABLED=true`.
- AI audit records for runs, prompt versions, token usage, estimated cost, eval cases, eval runs, prompt comparisons, and content exports.
- Local token-vector similarity for duplicate detection and personalization signals.
- Local SQLite backups, backup history, backup retention pruning, restore verification, offline restore script, database optimize/VACUUM, and runtime metrics.
- Nonce-based Content Security Policy for dynamic routes plus security response headers.
- Docker Compose localhost bind, container health check, non-root runtime user, and persistent data/backup volumes.

## Data Model

Current SQLite tables:

- Core: `migrations`, `sources`, `source_pillars`, `items`, `item_pillars`, `ingestion_runs`, `source_health`.
- Dashboard: `owner_feedback`, `favorite_lists`, `favorite_list_pillars`, `mute_rules`.
- AI: `ai_runs`, `ai_item_scores`, `ai_item_summaries`, `ai_cluster_summaries`, `ai_daily_briefs`, `ai_usage_events`, `prompt_versions`, `ai_eval_cases`, `ai_eval_runs`, `prompt_comparisons`, `content_exports`, `item_embeddings`, `item_similarities`.
- Operations: `backup_runs`, `restore_runs`, `source_quality_snapshots`, `source_suggestions`, `app_metrics`.

Migrations are app-managed SQL in `src/lib/db/migrations.ts` and run from runtime entry points.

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
| `AI_CURATION_ENABLED` | `false` | Scheduled/manual AI curation switch |
| `AI_UI_ENABLED` | `false` | Shows AI controls and AI-generated dashboard sections |
| `OPENAI_API_KEY` | unset | Optional OpenAI key for curation |
| `OPENAI_MODEL` | `gpt-5.4-mini` | Curation model |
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

Latest local certification on 2026-06-18:

```bash
PORT=3060 npm run quality:ci
```

Result:

- Unit tests: 24/24 passed.
- Integration tests: 7/7 passed.
- E2E tests: 9 passed; live OpenAI/feed smoke is skipped by default.
- Build: passed with no warnings.
- Audit: passed at high severity.
- Lighthouse: Performance 100, Accessibility 100, Best-Practices 100.

Live smoke also passed on 2026-06-18:

```bash
PORT=3061 LIVE_E2E=true npm run test:e2e:live
```

Live result: 18 sources attempted, 14 succeeded, 290 items retrieved, 11 AI-scored items, 4 story clusters, 1 daily brief, 6,075 tokens, estimated 17,010 micro-USD.

Docker verification on 2026-06-18:

- `docker compose up -d --build` built and started successfully.
- `docker compose ps` reported `in-the-know` healthy.
- `GET http://127.0.0.1:3000/api/health` returned `{"status":"ok","db":"ok"}`.

## Completed Milestones

### Milestone 1 — Foundation And Quality Gates — DONE

Completed implementation:

- Next.js 16 App Router, React 19, TypeScript 6 strict mode, Node 24, npm exact-pinned dependencies, and committed lockfile.
- Flat ESLint, Prettier, TypeScript checking, knip, Vitest, Playwright, Lighthouse, `quality`, and `quality:ci`.
- Zod environment validation, structured logger, constants, typed pillar catalog, status page, and `/api/health`.
- Security response headers, `.env.example`, gitleaks scan, npm audit gate, Dockerfile, Docker Compose, and GitHub Actions.
- Project docs and agent guidance files.

Certification:

- Current `quality:ci` passes.
- Current build emits standalone Next.js output with no warnings.
- Current Docker image builds and runs healthy.

### Milestone 2 — Public Feed Ingestion And Scheduler — DONE

Completed implementation:

- SQLite client, schema, migrations, WAL mode, and DB health check.
- Public RSS/Atom feed ingestion through `rss-parser`.
- Seeded public sources for website feeds, Reddit `.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub, YouTube, and other public website feeds.
- Feed normalization, canonical URL dedupe, excerpt cleanup, keyword pillar scoring, and item persistence.
- `ingestion_runs`, `source_health`, per-source error visibility, backoff/cooldown, 30-day retention pruning, and `/api/ingest`.
- Docker supervisor with standalone web server plus hourly cron worker.

Certification:

- Unit coverage validates URL handling, canonicalization, excerpt cleanup, pillar scoring, and env parsing.
- Integration coverage validates migration and seed idempotency against temp SQLite.
- Live public-feed smoke retrieved 290 real items from 18 sources, with 14 successful source fetches.

### Milestone 3 — Personal Dashboard And Feedback — DONE

Completed implementation:

- Dashboard shell with pillar filters, manual refresh, source health, deterministic ranking, and source drilldown.
- Save, hide, more-like-this, and less-like-this feedback with local preference weighting.
- Favorite pillar lists, active favorite selection, Saved For Later tab, save-in-place without feed navigation, saved-item feed exclusion, and mute rules.
- Owner-managed source CRUD, source test fetches, enable/disable/remove controls, OPML import/export, and website feed discovery.
- Source suggestions, source-quality scoring, stale-feed recommendations, and bulk pause for low-quality sources.
- Dashboard/API routes for sources, feedback, favorites, mutes, maintenance, metrics, evals, and AI tools.

Certification:

- E2E coverage validates dashboard render, health, source creation, feedback controls, CSP, and desktop/mobile overflow screenshots.
- Lighthouse gate passes with Performance 99, Accessibility 100, Best-Practices 100.
- Nonce-based CSP is active through `src/proxy.ts`.

### Milestone 4 — AI Curation Engine — DONE

Completed implementation:

- OpenAI Responses API curation with schema-constrained JSON and Zod validation.
- Persisted AI scores, summaries, key points, "why shown", confidence, risk flags, story clusters, daily briefs, content ideas, prompt versions, usage events, and cost estimates.
- Manual `/api/ai/curate` route and scheduled worker curation when `AI_CURATION_ENABLED=true`.
- AI eval fixtures, persisted eval runs, `/api/ai/evals`, provider retry/backoff, daily item cap, request timeout, and token/cost ledger.
- Prompt comparison tooling, brief history, local token-vector similarity, and Markdown draft-bundle export.

Certification:

- Unit and integration tests validate schema/eval behavior and AI-adjacent persistence without live OpenAI.
- Live OpenAI/feed smoke passed with 11 AI-scored items, 4 story clusters, 1 daily brief, 6,075 tokens, and estimated 17,010 micro-USD.

### Milestone 5 — Hardening, Backups, And Quality Tuning — DONE

Completed implementation:

- SQLite backup creation via WAL checkpoint and `VACUUM INTO`.
- Backup history, backup retention pruning, restore verification, offline restore script, database optimize/VACUUM, and Docker backup volume.
- Runtime metrics, source reliability telemetry, source-quality snapshots, host-aware redirects, nonce CSP, and health verification.
- Docker runtime fixes for `node-cron` availability and non-root data/backup mount ownership.
- Lighthouse gate, e2e visual checks, AI eval fixture suite, and full `quality:ci` certification.

Certification:

- `PORT=3060 npm run quality:ci` passes.
- Docker Compose build/start/health passes on `127.0.0.1:3000`.

## Security And Operations

- Local-only design: Docker Compose binds to `127.0.0.1:3000`.
- No login or registration flow exists.
- Secrets live in ignored local env files only. `.env.example` documents variable names without values.
- OpenAI curation is off by default and requires `OPENAI_API_KEY`.
- AI dashboard UI is hidden by default and requires `AI_UI_ENABLED=true`.
- AI runs enforce named caps for items/run, daily items, request timeout, retry/backoff, token usage, and estimated cost.
- Public feed URLs are validated and fetched with named timeouts.
- SQLite uses WAL, `busy_timeout`, backup via `VACUUM INTO`, restore verification via `PRAGMA integrity_check`, and optimize/VACUUM controls.
- Offline restore command:

```bash
npm run maintenance:restore -- --backup=./backups/example.db --target=./data/in-the-know.db --replace
```

Stop the app before replacing a live SQLite database file.

## Current Known Notices

- Several Reddit `.rss` sources return HTTP 429 during live runs. The app records those failures in source health and continues ingesting successful sources.
- The Docker/Next runtime logs a Node `[DEP0169] url.parse()` deprecation warning from the framework stack. It is non-blocking.
- `npm audit` reports 19 moderate transitive advisories. The `high` severity gate passes. Current groups are `postcss <8.5.10` through Next and OpenTelemetry/Sentry packages through Lighthouse.
