# PLAN - In The Know

Current implementation, roadmap, and certification record for the local personal
curation app.

## Product

In The Know is a personal home-desktop Docker dashboard for curating public feed
content by area of interest. It runs locally, binds to `127.0.0.1:3000` in Docker
Compose, stores data in SQLite, and has no account system.

Scheduled jobs pull public RSS/Atom-style sources, including website feeds,
Reddit `.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub
feeds, YouTube channel feeds, and other public website feeds. Each area of interest has at
least five seeded public sources, including at least two non-Reddit feeds.
OpenAI is optional and handles area-of-interest classification/ranking plus on-demand
article TLDR summaries.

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
- `worker`: cron worker that runs daily scheduled ingestion at the configured
  refresh time/timezone; the ingest route also runs OpenAI area-of-interest classification
  when a key has a successful test.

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
src/lib/ai               OpenAI area-of-interest classification and article summaries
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
- At least five seeded public sources per area of interest, with Reddit `.rss` coverage
  across the full area catalog and at least two non-Reddit feeds for every
  area of interest.
- Per-source health tracking, rate-limit/error visibility, failure cooldown,
  stale-source scoring, source-quality scoring, and bulk pause for low-quality
  sources.
- Item dedupe by canonical URL, excerpt cleanup, source-area assignment,
  optional keyword fallback, item retention pruning, and deterministic ranking.
- Dashboard area-of-interest filters with collapsible categories and checkbox controls.
- Area-of-interest selection includes Select all and Clear all controls.
- Manual refresh, save/hide/more/less feedback, named favorite area lists,
  mute rules, Saved For Later tab, save-in-place without feed navigation, and
  saved-item exclusion from the main feed.
- Feed and Saved For Later controls include page sizes of 10, 20, 50, 100, 500,
  and 1000 items, immediate page-size changes from the left-side selector on the
  Clear keywords row, paginated browsing across deduped results, keyword search,
  removable keyword chips inside the search entry, color-coded area chips on
  feed items, total feed/saved counts beside the page-size selector, item-level
  HTML export from each feed card, and uniform previous/next pagination controls
  below the result list with `results x-y of z` summaries.
- Settings tab grouped by status, automation, AI/sharing, source management,
  and filtering, with contextual tooltips for unclear controls.
- Settings keyword fallback defaults to automatic mode: enabled when no OpenAI
  key is configured, disabled when a key is configured, and manually overrideable
  through one auto-saving checkbox.
- Status tab shows overview status tiles, grouped operations, collapsible recent
  backup/restore runs, tight source quality/metrics rows, a prioritized source
  review queue with access to all source records, restore verification, database
  optimize, and source maintenance actions.
- Weekly source discovery runs use GPT-5.5 with high reasoning and OpenAI web
  search, then validate candidate RSS/Atom feeds before creating reviewable
  source suggestions. The same weekly run asks GPT-5.5 to assess locally
  repeated-failure sources; local guards only act on enabled sources with at
  least three consecutive failures, pausing seeded sources and deleting
  owner-managed sources.
- Optional OpenAI area-of-interest classification with schema-constrained JSON, Zod
  validation, valid area enums, AI score, confidence, "why shown", prompt
  records, token usage, estimated cost, daily caps, request timeout, and
  retry/backoff.
- OpenAI classification runs automatically after manual refresh and scheduled
  ingestion when the OpenAI key has a successful test recorded. Without a tested
  key, the feed uses deterministic source-area ranking plus automatic keyword
  fallback unless the owner overrides it.
- On-demand AI article summaries with source article fetching, TLDR output,
  stored summary state, and feed-style email share drafts with article links.
  Summary buttons are shown only when an OpenAI key is configured and has a
  successful connection test recorded.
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
  `source_suggestions`, `source_scan_runs`, `app_metrics`.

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
| `DAILY_REFRESH_TIME` | `06:00` | Default daily refresh time in `HH:MM` 24-hour format |
| `DAILY_REFRESH_TIME_ZONE` | `America/Los_Angeles` | Default IANA time zone for daily refresh |
| `SOURCE_SCAN_DAY` | `sunday` | Weekly source discovery weekday |
| `SOURCE_SCAN_TIME` | `07:00` | Weekly source discovery time in `HH:MM` 24-hour format |
| `SOURCE_SCAN_TIME_ZONE` | `DAILY_REFRESH_TIME_ZONE` | Optional Docker worker IANA time zone for weekly source discovery |
| `SOURCE_SCAN_MODEL` | `gpt-5.5` | OpenAI model used for weekly source discovery and repeated-failure review |
| `SOURCE_SCAN_REASONING_EFFORT` | `high` | Weekly source discovery/review reasoning effort |
| `SOURCE_SCAN_MAX_CANDIDATES` | `12` | Max source candidates validated per scan |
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
| `npm run security:secrets` | gitleaks filesystem scan over Git candidate files |
| `npm run test:e2e` | Playwright production-server e2e |
| `npm run quality:lighthouse` | Lighthouse Performance, Accessibility, Best-Practices; SEO is excluded |
| `npm run quality` | format, lint, typecheck, deadcode, unit, integration, build |
| `npm run quality:ci` | quality, audit, secret scan, e2e, Lighthouse |

## Active Retrofit Audit - 2026-06-19

Status: complete.

Current-state assessment:

- The repository already has a strict Next.js/React/TypeScript local dashboard
  architecture with validated env, SQLite persistence, Docker packaging,
  Playwright e2e, Lighthouse, CI, docs, and project-local agent instructions.
- The worktree contains substantial uncommitted product changes from the current
  retrofit session/history. They are treated as active work and must not be
  reverted.
- Runtime/package baseline was checked on Node `v24.12.0` and npm `11.6.2`;
  Docker runtime remains pinned to Node `24.13.0`.

Baseline commands and results before new remediation:

| Command | Result |
|---|---|
| `npm run quality` | Passed: format, lint, typecheck, knip, 48 unit tests, 17 integration tests, and build. |
| `npm run security:audit` | Passed at high severity; npm reported moderate transitive advisories in Next/PostCSS and Lighthouse/Sentry/OpenTelemetry. |
| `npm run test:e2e` | Passed: 17 production e2e tests, 2 live OpenAI tests skipped by default. |
| `npm run quality:lighthouse` | Passed: Performance 99, Accessibility 100, Best-Practices 100. |
| CI-equivalent `gitleaks detect --source . --no-git --redact --verbose --exit-code 1` | Failed locally by scanning ignored `.next` build artifacts containing framework-generated build keys. |
| `npm outdated --long` | Showed patch/minor updates available for several tools; no dependency upgrade was made because current required gates pass and the audit advisories do not have a clean stable package-manager fix. |

Gap analysis:

- Secret scanning existed in CI but not as a project package script, and the raw
  no-git filesystem command produced local false positives against generated
  `.next` artifacts after a build.
- `quality:ci` did not include local secret scanning, leaving one certification
  gate outside the documented aggregate script.
- Moderate npm advisories remain in transitive tooling/framework dependencies.
  They do not fail the configured high-severity audit gate, but must stay
  visible until upstream releases provide a clean stable fix.

Target remediation:

- Add a pinned gitleaks package script that downloads the project-approved
  scanner version without adding an npm dependency.
- Stage Git candidate files into a temporary scan tree so generated,
  dependency, and ignored local secret files are excluded while tracked and
  untracked committable files are still scanned.
- Include secret scanning in `quality:ci` and reuse the same script in CI.
- Add a focused unit check for the secret-scan policy config.
- Update README, CHANGELOG, PLAN, and local agent instructions to match the
  actual gate.

Risk and rollback:

- The new secret scan downloads the pinned gitleaks release during
  `quality:ci`; network failure can fail CI just like `npm audit`.
- Rollback is limited to removing `security:secrets`, the script, the unit test,
  and the CI/docs references.

Open questions:

- None for this remediation. No product behavior, data migration, live
  infrastructure, or irreversible action is required.

Certification result:

- `npm run quality:ci` passed after adding the `security:secrets` gate.
- `docker compose build`, `docker compose up -d`, `docker compose ps`, and
  `GET http://127.0.0.1:3000/api/health` passed against the rebuilt image.

## Certification

Latest certification on 2026-06-19:

- `npm run quality:ci`: passed.
- Unit suite: 12 files, 49 tests passed inside `quality:ci`.
- Integration suite: 4 files, 17 tests passed inside `quality:ci`.
- Secret scan: gitleaks scanned Git candidate files and found no leaks inside
  `quality:ci`.
- Production e2e suite: 17 tests passed, 2 live OpenAI tests skipped by default
  inside `quality:ci`.
- Lighthouse: Performance 99, Accessibility 100, Best-Practices 100; SEO is
  excluded.
- Rendered Playwright QA: feed desktop light, status desktop light, and feed
  mobile dark loaded with no console errors, no horizontal overflow, no footer
  overlap, sticky feed controls pinned at top, sidebar pinned to the footer, and
  no sampled contrast below 4.5:1.
- `npm run test:e2e:live` with `LIVE_E2E=true` and `OPENAI_API_KEY`: 2 live
  OpenAI tests passed on 2026-06-18.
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
- At least five seeded sources per area of interest, including at least two
  non-Reddit feeds per area.
- Feed normalization, canonical URL dedupe, excerpt cleanup, source area
  assignment, optional keyword fallback, and item persistence.
- `ingestion_runs`, `source_health`, per-source error visibility,
  backoff/cooldown, 30-day retention pruning, and `/api/ingest`.
- Docker supervisor with standalone web server plus daily scheduled refresh worker.

Certification:

- Unit coverage validates URL handling, canonicalization, excerpt cleanup,
  area scoring, seeded source coverage, and env parsing.
- Integration coverage validates migration and seed idempotency against temp
  SQLite.

### Milestone 3 - Personal Dashboard And Feedback - DONE

Completed implementation:

- Dashboard shell with collapsible checkbox area-of-interest filters, manual refresh,
  deterministic ranking, and source health/status views.
- Feed and Saved For Later limit, pagination, and keyword chip filters across
  deduped results.
- Save, hide, more-like-this, and less-like-this feedback with local preference
  weighting.
- Favorite area lists, active favorite selection, Saved For Later tab,
  save-in-place without feed navigation, saved-item feed exclusion, and mute
  rules.
- Owner-managed source CRUD, source test fetches, enable/disable/remove
  controls, OPML import/export, website feed discovery, source suggestions,
  source-quality scoring, stale-feed recommendations, and bulk pause for
  low-quality sources.
- Settings tab, revamped Status tab, compact right-aligned pinned footer status
  metrics with latest ingestion/AI run details, sticky sidebar aligned with the
  feed tabs and pinned to the footer, auto-saving keyword fallback checkbox,
  full-width shell, and current accent color `#0b6fae`.

Certification:

- E2E coverage validates dashboard render, tabs, settings, status, source
  creation, area filtering, Select all/Clear all, save-for-later behavior,
  feedback controls, CSP, footer clearance, and desktop/mobile overflow
  screenshots.
- Nonce-based CSP is active through `src/proxy.ts`.

### Milestone 4 - AI Pillar Curation And Article Summaries - DONE

Completed implementation:

- OpenAI Responses API curation with schema-constrained JSON and Zod validation.
- Strict classification response schema: item IDs, scores, confidence, valid
  pillar slugs, and "why shown".
- Persisted AI scores, confidence, "why shown", area assignments, prompt
  version, usage events, and cost estimates.
- Local Settings form for entering or clearing an OpenAI API key; the UI never
  displays stored key material.
- OpenAI key connection testing; AI summary buttons stay hidden until a
  configured key has a successful test, then disable once the item has a cached
  summary.
- `/api/ai/curate` route plus automatic post-ingestion curation; provider
  requests require a successful OpenAI key test.
- Manual `/api/ai/summarize` route for item-level article TLDR generation,
  `/api/ai/summarize/share` for default-email-client share drafts, and
  `/api/feed/export` for item-level HTML export.
- Provider retry/backoff, daily item cap, request timeout, and token/cost ledger.

Certification:

- Unit coverage validates accepted classification payloads, rejects non-
  classification fields, and rejects unknown pillar slugs.
- Unit coverage validates share email formatting.
- Live OpenAI e2e validates curation plus article summary when `LIVE_E2E=true`
  and `OPENAI_API_KEY` are present.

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

- Add a local review queue for confirming or correcting AI area assignments.
- Feed corrected area decisions back into future ranking prompts without any
  remote account dependency.
- Add per-area quality targets and surface weak areas in Status.
- Add local review reports for AI area and summary outputs.

### Milestone 7 - Source Reliability Expansion - PLANNED

- Add source freshness trend charts in Status.
- Add per-area source diversity checks beyond the minimum three-source floor.
- Improve source suggestion scoring with feed freshness, duplicate rate, and
  source health history.
- Extend weekly AI source discovery with per-area coverage targets and source
  freshness trend inputs.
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
- Public feed URLs are validated and fetched with named timeouts, host-aware
  concurrency, bounded response bodies, and `Retry-After` cooldown handling.
- SQLite uses WAL, `busy_timeout`, backup via `VACUUM INTO`, restore
  verification via `PRAGMA integrity_check`, and optimize/VACUUM controls.
- Offline restore command:

```bash
npm run maintenance:restore -- --backup=./backups/example.db --target=./data/in-the-know.db --replace
```

Stop the app before replacing a live SQLite database file.

## Current Known Notices

- Some Reddit `.rss` sources can return HTTP 429 during live runs. The app now
  avoids same-host fetch bursts, respects `Retry-After` when present, records
  failures in source health, and continues ingesting successful sources.
- The Docker/Next runtime can log a Node `[DEP0169] url.parse()` deprecation
  warning from the framework stack. It is non-blocking.
- `npm audit --audit-level=high` passes, but npm currently reports moderate
  transitive advisories through Next/PostCSS and Lighthouse/Sentry/OpenTelemetry
  with no clean stable package-manager fix; keep this under review during
  dependency maintenance.
