# Research Feeds

Local dashboard for curating official research publications, journals, preprints,
and scholarly sources for professional use.

Research Feeds is a Next.js/SQLite app that ingests official source endpoints,
dedupes records, maps items to research disciplines, and optionally uses OpenAI
for source discovery and article TLDR summaries. It has no account
system and is designed to run locally or in a localhost-bound Docker container.

## Source Model

RSS/Atom is not the whole sourcing strategy. It is one adapter.

Preferred source order:

1. Official scholarly APIs and indexes where available.
2. Official journal, society, repository, or agency RSS/Atom table-of-contents feeds.
3. Owner-managed official source endpoints added in Settings or OPML.

Current implemented source kinds:

| Kind | Use |
|---|---|
| `biorxiv` | Official bioRxiv JSON API records |
| `medrxiv` | Official medRxiv JSON API records |
| `arxiv` | Official arXiv category RSS feeds |
| `rss` | Official RSS publication feeds |
| `atom` | Official Atom publication feeds |

The seeded catalog excludes social feeds, consumer news, generic magazines,
personal blogs, scraped mirrors, and non-official firehoses.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 |
| Framework | Next.js 16 App Router, React 19 |
| Language | TypeScript 6 strict mode |
| Data | SQLite via `better-sqlite3` and Drizzle |
| Feed parsing | `rss-parser` |
| HTML source discovery | `cheerio` |
| OPML | `fast-xml-parser` |
| AI | OpenAI Responses API via `openai` |
| Scheduling | `node-cron` |
| Validation | Zod 4 |
| Tests | Vitest 4 + Playwright |
| Container | Docker multi-stage standalone image, non-root runtime |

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
npm run dev
npm run build
npm run start
npm run test:watch
```

## Quality

```bash
npm run format:check
npm run lint
npm run typecheck
npm run deadcode
npm run test:unit
npm run test:integration
npm run build
npm run quality
npm run quality:ci
```

`npm run quality:ci` also runs audit, secret scan, e2e, and Lighthouse. E2E and
Lighthouse need a production build and Playwright Chromium.

## Production Hardening

- Mutating browser routes reject cross-origin requests with an `Origin` header
  that does not match the app or configured reverse-proxy origin.
- Work-triggering endpoints use POST. GET on ingestion, source discovery, and
  source scanning returns `405 Method Not Allowed`.
- Outbound source, discovery, and article-summary fetches validate public URLs,
  reject private/reserved DNS targets, and re-check redirects before following
  them.
- OpenAI source discovery has no app-level candidate cap. Provider rate limits,
  model context limits, and invalid responses still fail visibly and are
  recorded.

## Environment

Documented in [`.env.example`](.env.example). Important variables:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Dashboard listen port |
| `APP_HOST_PORT` | `3000` | Docker Compose host port; change when another local app owns 3000 |
| `DATABASE_PATH` | `./data/research-feeds.db` | SQLite database path |
| `DAILY_REFRESH_TIME` | `06:00` | Scheduled ingestion time |
| `SOURCE_SCAN_MODEL` | `gpt-5.5` | OpenAI model for source discovery |
| `RETENTION_DAYS` | `30` | Item retention window |
| `OPENAI_API_KEY` | unset | Optional source discovery and summary key |
| `OPENAI_SUMMARY_MODEL` | `gpt-5.5` | OpenAI article TLDR summary model |

## Project Structure

```text
src/app                  Next.js pages and API routes
src/lib/pillars          research discipline catalog
src/lib/sources          source catalog, validation, discovery, OPML, quality
src/lib/ingestion        source adapters, normalization, persistence
src/lib/db               SQLite schema and migrations
src/lib/dashboard        dashboard queries, preferences, feedback
src/lib/ai               OpenAI client, key test, article summaries, and sharing
tests                    unit, integration, e2e
```

## Docker

```bash
docker build -t research-feeds .
docker run --rm -p 127.0.0.1:3000:3000 \
  -v research_feeds_data:/app/data \
  -v research_feeds_backups:/app/backups \
  research-feeds
```

or:

```bash
docker compose up --build
```

If host port 3000 is already in use:

```bash
APP_HOST_PORT=3001 docker compose up --build
```

## Support this project

If this project saves you time, you can
[buy me a coffee](https://www.paypal.com/donate/?hosted_button_id=Q9VC7B42R7K82)
via PayPal. Thank you!
