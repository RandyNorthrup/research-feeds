# In The Know

Personal home-desktop Docker curation dashboard. Scheduled jobs pull public,
account-free RSS/Atom-style sources for topic pillars: website feeds, Reddit
`.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub feeds,
YouTube channel feeds, and other public website feeds. You pick pillars, and the
dashboard generates a private feed of content you are interested in.

Optional OpenAI curation can rank, summarize, cluster, brief, and explain
retrieved items. AI dashboard controls are hidden unless `AI_UI_ENABLED=true`.
The dashboard is localhost-only and has no login screen or account system.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 |
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 6 (strict) |
| Data | SQLite via `better-sqlite3` and Drizzle |
| Feeds | `rss-parser` |
| AI | OpenAI Responses API via `openai` |
| Scheduling | `node-cron` |
| Validation | Zod 4 |
| Lint / Format | ESLint 9 (flat, type-aware) + Prettier 3 |
| Dead code | knip |
| Tests | Vitest 4 (unit/integration) + Playwright (e2e) |
| Container | Docker (multi-stage, standalone, non-root) |
| CI | GitHub Actions |

## Current Capabilities

- Public feed ingestion for RSS/Atom sources, Reddit `.rss`, Bluesky public
  profile RSS, arXiv RSS, Hacker News RSS, GitHub/YouTube/public website feeds.
- SQLite persistence with source health, ingestion runs, item dedupe, pillar
  tagging, 30-day pruning, per-source failure cooldown, source quality scoring,
  and stale-feed recommendations.
- Owner-managed sources with feed URL validation, test fetches, enable/disable,
  remove/hide controls, OPML import/export, website feed discovery, and scored
  source suggestions for owner approval.
- Dashboard with pillar filters, manual refresh, source health, save/hide
  feedback, more/less feedback, named favorite pillar lists, mute rules, saved
  for later tab, save-in-place without feed navigation, saved-item feed
  exclusion, and deterministic ranking by default.
- Optional OpenAI curation with schema-validated ranking, summaries, key points,
  "why shown", confidence, risk flags, story clusters, daily briefs, private
  content ideas, owner feedback weighting, prompt-version records,
  token-usage/cost logging, and dashboard controls gated by `AI_UI_ENABLED`.
- AI eval fixtures, prompt comparison, brief history, local similarity detection,
  and Markdown draft-bundle export run without live OpenAI access.
- Local SQLite backup, restore verification, backup history, OPML export,
  database optimize controls, restore script, and runtime metrics.
- Docker supervisor runs the Next.js server plus hourly worker in one container;
  the worker can run AI curation after ingestion when enabled.
- Localhost-only personal dashboard with no auth flow and nonce-based CSP.

## Requirements

- Node.js >= 22.19 (the repo pins 24.13 in `.nvmrc`).
- npm.
- Docker for container builds/runs.

## Installation

```bash
npm ci
cp .env.example .env
```

## Development Commands

```bash
npm run dev     # start Next.js dev server at http://localhost:3000
npm run build   # production build
npm run start   # serve the standalone production build
```

## Test Commands

```bash
npm run test             # all Vitest suites
npm run test:unit        # unit tests
npm run test:integration # integration tests
npm run test:e2e         # Playwright e2e
npm run test:e2e:live    # live feed + OpenAI smoke test
npm run test:watch       # Vitest watch mode
npm run quality:lighthouse # Lighthouse perf/a11y/best-practices gate
```

`npm run test:e2e` needs Playwright Chromium installed:

```bash
npx playwright install chromium
```

`npm run test:e2e:live` requires `LIVE_E2E=true`, `AI_UI_ENABLED=true`, and
`OPENAI_API_KEY`.

## Quality Commands

```bash
npm run format:check    # Prettier check
npm run lint            # ESLint, zero warnings
npm run typecheck       # tsc --noEmit
npm run deadcode        # knip
npm run security:audit  # npm audit at high severity
npm run quality         # format + lint + typecheck + deadcode + unit + integration + build
npm run quality:ci      # quality + audit + e2e + Lighthouse
npm run maintenance:restore -- --backup=./backups/example.db --target=./data/in-the-know.db
```

## Environment Variables

Documented in [`.env.example`](.env.example).

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `development`, `test`, or `production` |
| `PORT` | no | `3000` | Dashboard listen port |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, or `error` |
| `DATABASE_PATH` | no | `./data/in-the-know.db` | SQLite database path |
| `INGEST_CRON` | no | `0 * * * *` | Scheduled ingestion cadence |
| `RETENTION_DAYS` | no | `30` | Stale item retention window |
| `BACKUP_DIR` | no | `./backups` | SQLite backup output directory |
| `BACKUP_RETENTION_DAYS` | no | `30` | Local backup file retention |
| `AI_CURATION_ENABLED` | no | `false` | Enables scheduled/manual AI curation when a key is present |
| `AI_UI_ENABLED` | no | `false` | Shows AI controls and AI-generated dashboard sections |
| `OPENAI_API_KEY` | no | - | Optional key for AI curation; keep in ignored env only |
| `OPENAI_MODEL` | no | `gpt-5.4-mini` | OpenAI model used for curation |
| `AI_MAX_ITEMS_PER_RUN` | no | `12` | Max candidate items per AI curation run |
| `AI_DAILY_ITEM_LIMIT` | no | `100` | Max AI-scored items per day |
| `AI_REQUEST_TIMEOUT_MS` | no | `30000` | OpenAI request timeout |

Environment variables are validated at startup by `src/instrumentation.ts`.

## Project Structure

```text
.
|-- src/
|   |-- app/                 # Next.js App Router pages and API routes
|   |-- instrumentation.ts   # startup env validation and boot log
|   `-- lib/
|       |-- ai/              # optional OpenAI curation
|       |-- config/          # env and logger
|       |-- dashboard/       # dashboard queries and feedback
|       |-- db/              # SQLite schema and migrations
|       |-- http/            # request/redirect helpers
|       |-- ingestion/       # feed normalization, tagging, persistence
|       |-- maintenance/     # SQLite backup and optimize routines
|       |-- pillars/         # catalog and types
|       `-- sources/         # source catalog and URL validation
|-- docker/
|   |-- entrypoint.mjs       # web + worker supervisor
|   `-- worker.mjs           # cron-triggered ingestion
|-- scripts/
|   |-- lighthouse-check.mjs
|   |-- restore-backup.mjs
|   `-- serve-standalone.mjs
|-- tests/
|   |-- e2e/
|   |-- integration/
|   `-- unit/
|-- Dockerfile
|-- docker-compose.yml
|-- PLAN.md
|-- CHANGELOG.md
|-- AGENTS.md
`-- CLAUDE.md
```

## Docker

```bash
docker build -t in-the-know .
docker run --rm -p 127.0.0.1:3000:3000 in-the-know
```

or:

```bash
docker compose up --build
```

The container runs as a non-root user, exposes a `/api/health` health check,
binds to localhost by default, and stores SQLite data/backups in Docker volumes.

## Security Notes

- No secrets belong in the repo. `.env` is gitignored; `.env.example` documents
  variable names only.
- Environment input is schema-validated at startup.
- Security response headers and nonce-based Content Security Policy are applied
  to dynamic routes.
- `npm audit` at high severity and gitleaks run in CI.

## Troubleshooting

- `tsc` cannot find Next types / `next-env.d.ts`: run `npm run build` or
  `npm run dev` once.
- Playwright e2e cannot launch a browser: run `npx playwright install chromium`.
- `npm ci` engine error: install Node >= 22.19.
