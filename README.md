# In The Know

Personal home-desktop Docker dashboard for curating public, account-free feed
content by area of interest. It runs locally, stores everything in SQLite, and has no
login screen or account system.

The app pulls public RSS/Atom-style sources, including website feeds, Reddit
`.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub feeds,
YouTube channel feeds, and other public website feeds. Each area of interest has at least
five seeded public sources, including at least two non-Reddit feeds. OpenAI is
optional and handles two local workflows: area-of-interest classification/ranking and
on-demand article TLDR summaries.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 |
| Framework | Next.js 16 App Router, React 19 |
| Language | TypeScript 6 strict mode |
| Data | SQLite via `better-sqlite3` and Drizzle |
| Feeds | `rss-parser` |
| AI | OpenAI Responses API via `openai` |
| Scheduling | `node-cron` |
| Validation | Zod 4 |
| Lint / Format | ESLint 9 flat config + Prettier 3 |
| Dead code | knip |
| Tests | Vitest 4 + Playwright |
| Container | Docker multi-stage standalone image, non-root runtime |
| CI | GitHub Actions |

## Current Capabilities

- Public feed ingestion for RSS/Atom, Reddit `.rss`, Bluesky profile RSS, arXiv,
  Hacker News, GitHub, YouTube, and public website feeds.
- Source seeding with at least five public sources per area of interest, at least two
  non-Reddit feeds per area, plus
  owner-managed source CRUD, source test fetches, enable/disable/hide controls,
  OPML import/export, feed discovery, scored source suggestions, and weekly
  GPT-5.5 source scans that validate feeds before queuing suggestions and
  pause or remove AI-assessed sources with repeated local failures.
- SQLite persistence with source health, source quality, ingestion runs,
  canonical URL dedupe, excerpt cleanup, 30-day item pruning, per-source
  cooldown, and runtime metrics.
- Dashboard with collapsible checkbox area-of-interest filters, favorite area lists,
  manual refresh, deterministic ranking, save/hide/more/less feedback, mute
  rules, Saved For Later tab, saved-item exclusion from the main feed, feed and
  Saved For Later page-size controls, paginated browsing, keyword search chips,
  visible total counts beside page-size controls, and item-level HTML export
  from each feed card.
- Settings tab grouped by status, automation, AI/sharing, source management,
  and filtering, with tooltips for less obvious controls. Keyword fallback uses
  automatic mode by default: on when no OpenAI key is configured, off when a key
  is configured, unless manually overridden.
- Status tab for overview statuses, source health rows, source quality, metrics,
  restore verification, database optimize, and low-quality source pausing.
- Optional OpenAI area-of-interest curation with schema-constrained JSON, Zod validation,
  valid area enums, AI score/confidence, "why shown", token/cost logging,
  retry/backoff, daily caps, and request timeout controls. When a key has a
  successful test, curation runs after feed refresh and scheduled ingestion.
- AI summary buttons appear on feed items only after an API key is configured
  and successfully tested, then disable once that item has a cached summary.
  Share buttons appear when a summary can be generated or already exists, then
  open the default email client with a cached or newly generated feed-style AI
  summary and article links. Summaries fetch the source article and produce a
  TLDR.
- Local SQLite backup creation, backup history, backup retention, restore
  verification, offline restore script, and nonce-based CSP/security headers.
- Docker supervisor runs the Next.js server plus the scheduled ingestion worker
  in one localhost-bound container.

## Requirements

- Node.js >= 22.19.0. The repo pins Node 24.13 in `.nvmrc`.
- npm.
- Docker for container builds/runs.
- Git, `curl`, and `tar` for `npm run security:secrets`.
- Playwright Chromium for e2e and Lighthouse checks.

## Installation

```bash
npm ci
cp .env.example .env
```

## Development

```bash
npm run dev       # start Next.js dev server at http://localhost:3000
npm run build     # production build
npm run start     # serve the standalone production build; run build first
npm run test:watch # Vitest watch mode
npm run prepare    # install/refresh local Husky hooks; npm install runs it automatically
```

## Tests

```bash
npm run test               # all Vitest suites
npm run test:unit          # unit tests
npm run test:integration   # integration tests
npm run test:e2e           # Playwright e2e
npm run test:e2e:live      # live OpenAI curation + article summary test
npm run quality:lighthouse # Lighthouse gate
```

Direct `npm run test:e2e`, `npm run test:e2e:live`, and
`npm run quality:lighthouse` runs need a current production build first:

```bash
npm run build
```

`npm run quality:ci` runs the build before e2e and Lighthouse automatically.

E2E and Lighthouse need Playwright Chromium installed:

```bash
npx playwright install chromium
```

`npm run test:e2e:live` requires `LIVE_E2E=true` and `OPENAI_API_KEY`.

## Quality

```bash
npm run format          # write Prettier formatting changes
npm run format:check    # Prettier check
npm run lint            # ESLint, zero warnings
npm run lint:fix        # auto-fix supported lint issues
npm run typecheck       # tsc --noEmit
npm run deadcode        # knip
npm run security:audit  # npm audit at high severity
npm run security:secrets # gitleaks scan over Git candidate files; downloads pinned gitleaks
npm run quality         # format + lint + typecheck + deadcode + unit + integration + build
npm run quality:ci      # quality + audit + secret scan + e2e + Lighthouse
```

Restore command syntax:

```bash
npm run maintenance:restore -- --backup=./backups/example.db --target=./data/in-the-know.db
```

## Environment

Documented in [`.env.example`](.env.example).

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `development`, `test`, or `production` |
| `PORT` | no | `3000` | Dashboard listen port |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn`, or `error` |
| `DATABASE_PATH` | no | `./data/in-the-know.db` | SQLite database path |
| `DAILY_REFRESH_TIME` | no | `06:00` | Default daily refresh time in `HH:MM` 24-hour format |
| `DAILY_REFRESH_TIME_ZONE` | no | `America/Los_Angeles` | Default IANA time zone for daily refresh |
| `SOURCE_SCAN_DAY` | no | `sunday` | Weekly source scan weekday |
| `SOURCE_SCAN_TIME` | no | `07:00` | Weekly source scan time in `HH:MM` 24-hour format |
| `SOURCE_SCAN_TIME_ZONE` | no | `DAILY_REFRESH_TIME_ZONE` | Optional IANA time zone for Docker weekly source scan |
| `SOURCE_SCAN_MODEL` | no | `gpt-5.5` | OpenAI model used for weekly source discovery and repeated-failure source review |
| `SOURCE_SCAN_REASONING_EFFORT` | no | `high` | Reasoning effort for source discovery/review: `low`, `medium`, `high`, or `xhigh` |
| `SOURCE_SCAN_MAX_CANDIDATES` | no | `12` | Max source candidates evaluated per weekly scan |
| `RETENTION_DAYS` | no | `30` | Stale item retention window |
| `BACKUP_DIR` | no | `./backups` | SQLite backup output directory |
| `BACKUP_RETENTION_DAYS` | no | `30` | Local backup file retention |
| `OPENAI_API_KEY` | no | - | Optional key; can also be entered in Settings |
| `OPENAI_MODEL` | no | `gpt-5.4-mini` | OpenAI model used for curation and summaries |
| `AI_MAX_ITEMS_PER_RUN` | no | `12` | Max candidate items per AI run |
| `AI_DAILY_ITEM_LIMIT` | no | `100` | Max AI-scored items per day |
| `AI_REQUEST_TIMEOUT_MS` | no | `30000` | OpenAI request timeout |

Environment variables are validated at startup by `src/instrumentation.ts`.

## Project Structure

```text
.
|-- src/
|   |-- app/                 # Next.js pages and API routes
|   |-- instrumentation.ts   # startup env validation and boot log
|   `-- lib/
|       |-- ai/              # OpenAI curation and article summaries
|       |-- config/          # env and logger
|       |-- dashboard/       # dashboard queries, preferences, feedback
|       |-- db/              # SQLite schema and migrations
|       |-- http/            # request/redirect helpers
|       |-- ingestion/       # feed normalization, scoring, persistence
|       |-- maintenance/     # SQLite backup and optimize routines
|       |-- metrics/         # runtime metrics
|       |-- pillars/         # pillar catalog and types
|       `-- sources/         # source catalog, validation, OPML, discovery
|-- docker/                  # web/worker supervisor and scheduled worker
|-- scripts/                 # Lighthouse, secret scan, restore, standalone serve helpers
|-- tests/                   # unit, integration, e2e
|-- Dockerfile
|-- docker-compose.yml
|-- PLAN.md
|-- CHANGELOG.md
`-- AGENTS.md
```

## Docker

```bash
docker build -t in-the-know .
docker run --rm -p 127.0.0.1:3000:3000 \
  -v in_the_know_data:/app/data \
  -v in_the_know_backups:/app/backups \
  in-the-know
```

or:

```bash
docker compose up --build
```

The container runs as a non-root user and exposes `/api/health`. Docker Compose
binds to localhost by default and stores SQLite data/backups in named Docker
volumes; use equivalent volume mounts with plain `docker run` if you need
persistent data.

## Security Notes

- No secrets belong in the repo. `.env` is gitignored; `.env.example` documents
  variable names only.
- The OpenAI key can be stored locally through Settings or provided through an
  ignored local env file. The UI never displays the stored key.
- Environment input is schema-validated at startup.
- Security response headers and nonce-based Content Security Policy are applied
  to dynamic routes.
- `npm audit` at high severity and gitleaks run through `npm run quality:ci` and CI.
- `npm run security:secrets` scans tracked and untracked Git candidate files,
  so ignored local `.env` files are not scanned unless they are already tracked.

## Troubleshooting

- `tsc` cannot find Next types / `next-env.d.ts`: run `npm run build` or
  `npm run dev` once.
- `npm run start`, `npm run test:e2e`, or `npm run quality:lighthouse` cannot
  find `.next/standalone/server.js`: run `npm run build` first.
- Playwright e2e cannot launch a browser: run `npx playwright install chromium`.
- `npm ci` engine error: install Node >= 22.19.0.
- `npm run security:secrets` fails before scanning: confirm Git, `curl`, `tar`,
  and network access to GitHub releases are available.
