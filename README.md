# In The Know

Personal home-desktop Docker dashboard for curating public, account-free feed
content by topic pillar. It runs locally, stores everything in SQLite, and has no
login screen or account system.

The app pulls public RSS/Atom-style sources, including website feeds, Reddit
`.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News RSS, GitHub feeds,
YouTube channel feeds, and other public website feeds. Each pillar has at least
three seeded public sources. OpenAI is optional and handles two local workflows:
pillar classification/ranking and on-demand article TLDR summaries.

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
- Source seeding with at least three public sources per pillar, plus
  owner-managed source CRUD, source test fetches, enable/disable/hide controls,
  OPML import/export, feed discovery, and scored source suggestions.
- SQLite persistence with source health, source quality, ingestion runs,
  canonical URL dedupe, excerpt cleanup, 30-day item pruning, per-source
  cooldown, and runtime metrics.
- Dashboard with collapsible checkbox pillar filters, favorite pillar lists,
  manual refresh, deterministic ranking, save/hide/more/less feedback, mute
  rules, Saved For Later tab, and saved-item exclusion from the main feed.
- Settings tab for source management, mute rules, OpenAI API key entry, and an
  optional keyword fallback toggle. Keyword fallback is off by default.
- Status tab for source health, source quality, metrics, restore verification,
  database optimize, and low-quality source pausing.
- Optional OpenAI pillar curation with schema-constrained JSON, Zod validation,
  valid pillar enums, AI score/confidence, "why shown", token/cost logging,
  retry/backoff, daily caps, and request timeout controls.
- AI summary buttons appear on feed items only after an API key is configured and
  successfully tested. Summaries fetch the source article, produce a TLDR, and
  can be exported as HTML with reference links.
- Local SQLite backup creation, backup history, backup retention, restore
  verification, offline restore script, and nonce-based CSP/security headers.
- Docker supervisor runs the Next.js server plus the scheduled ingestion worker
  in one localhost-bound container.

## Requirements

- Node.js >= 22.19.0. The repo pins Node 24.13 in `.nvmrc`.
- npm.
- Docker for container builds/runs.

## Installation

```bash
npm ci
cp .env.example .env
```

## Development

```bash
npm run dev     # start Next.js dev server at http://localhost:3000
npm run build   # production build
npm run start   # serve the standalone production build
```

## Tests

```bash
npm run test               # all Vitest suites
npm run test:unit          # unit tests
npm run test:integration   # integration tests
npm run test:e2e           # Playwright e2e
npm run test:e2e:live      # live OpenAI curation + article summary/export test
npm run quality:lighthouse # Lighthouse gate
```

`npm run test:e2e` needs Playwright Chromium installed:

```bash
npx playwright install chromium
```

`npm run test:e2e:live` requires `LIVE_E2E=true` and `OPENAI_API_KEY`.

## Quality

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

## Environment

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
| `AI_CURATION_ENABLED` | no | `false` | Enables scheduled worker curation after ingestion when the OpenAI key has a successful test |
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
|-- scripts/                 # Lighthouse, restore, standalone serve helpers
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
docker run --rm -p 127.0.0.1:3000:3000 in-the-know
```

or:

```bash
docker compose up --build
```

The container runs as a non-root user, exposes `/api/health`, binds to localhost
by default, and stores SQLite data/backups in Docker volumes.

## Security Notes

- No secrets belong in the repo. `.env` is gitignored; `.env.example` documents
  variable names only.
- The OpenAI key can be stored locally through Settings or provided through an
  ignored local env file. The UI never displays the stored key.
- Environment input is schema-validated at startup.
- Security response headers and nonce-based Content Security Policy are applied
  to dynamic routes.
- `npm audit` at high severity and gitleaks run in CI.

## Troubleshooting

- `tsc` cannot find Next types / `next-env.d.ts`: run `npm run build` or
  `npm run dev` once.
- Playwright e2e cannot launch a browser: run `npx playwright install chromium`.
- `npm ci` engine error: install Node >= 22.19.0.
