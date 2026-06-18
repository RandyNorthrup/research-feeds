# Changelog

All notable applied changes are documented here.

## [Unreleased]

### Added

- Public RSS/Atom ingestion with source seeding, source health, ingestion logs,
  canonical URL dedupe, item retention pruning, and `/api/ingest`.
- Seeded public source coverage across RSS/Atom, Reddit `.rss`, Bluesky public
  profile RSS, arXiv RSS, Hacker News, GitHub, YouTube, and public website
  feeds, with at least three seeded sources per pillar.
- Owner-managed source CRUD, source test fetches, enable/disable/hide controls,
  OPML import/export, HTML feed discovery, per-source cooldown/backoff,
  source-quality scoring, and source suggestions.
- Dynamic personal dashboard with collapsible checkbox pillar filters, manual
  refresh, source health, deterministic ranking, save/hide/more/less feedback,
  favorite pillar lists, mute rules, Saved For Later, Settings, and Status tabs.
- Select all and Deselect all pillar controls.
- Save-in-place behavior that moves articles to Saved For Later without leaving
  the feed and keeps saved articles out of the main feed.
- Settings controls for OpenAI API key entry, stored-key clearing, and optional
  keyword pillar fallback. Keyword fallback is off by default.
- Optional OpenAI Responses API pillar classification with schema-validated
  scores, confidence, valid pillar slugs, "why shown", prompt-version records,
  token-usage records, estimated cost records, retry/backoff, and `/api/ai/curate`.
- OpenAI API key connection testing; item-level AI summary buttons appear only
  after a configured key has a successful test.
- On-demand article TLDR summaries with fetched article text, stored summary
  state, cached summary reuse, and HTML export including reference links.
- Maintenance tooling: SQLite backup creation, backup retention pruning, backup
  history, restore verification, offline restore script, database
  optimize/VACUUM route, runtime metrics, and a dedicated Docker backup volume.
- Security/performance tooling: nonce-based CSP and Lighthouse
  Performance/Accessibility/Best-Practices gate.
- Docker supervisor that runs the standalone web server and cron worker in one
  localhost-bound container.
- Test coverage across unit, integration, production-server e2e,
  skipped-by-default live OpenAI curation and article summary/export e2e, and
  Lighthouse.

### Changed

- Docker Compose binds the dashboard to `127.0.0.1:3000`.
- OpenAI pillar classification runs automatically after feed refresh and
  scheduled ingestion when the OpenAI key has a successful test.
- Form/API redirects use the request host and preserve the active tab where
  relevant.
- Pillar filters use left-aligned checkboxes and collapsible categories.
- Feed status chips live in a pinned footer status bar.
- Settings and operational status live in their own tabs.
- Refresh feeds lives in the Curated Feed header on the right side.
- Curate and summary controls use tested-key state instead of showing for an
  unverified key.
- AI curation routes require a successful OpenAI key test before making provider
  requests.
- Runtime cleanup keeps key-tested curation as the only AI switch, removes stale
  test/runtime wiring, and keeps existing SQLite databases compatible with the
  current migration names.
- The app accent color is `#0e72b5`.
- `npm run quality` includes the integration suite.
- `npm run quality:ci` includes audit, Playwright e2e, and Lighthouse.
- Playwright e2e uses an isolated production server on port `3100` by default.

### Verified

- `npm run typecheck` passed on 2026-06-18.
- `npm run test:unit` passed on 2026-06-18: 8 files, 30 tests.
- `npm run test:integration` passed on 2026-06-18: 1 file, 7 tests.
- `npm run quality:ci` passed on 2026-06-18: format, lint, typecheck,
  deadcode, unit, integration, build, high-severity audit, production e2e, and
  Lighthouse.
- `npm run test:e2e:live` passed on 2026-06-18 with `LIVE_E2E=true` and
  `OPENAI_API_KEY`: 2 live OpenAI tests.

## [0.1.0] - 2026-06-08

### Added

- Next.js 16 App Router, React 19, TypeScript 6 strict mode, Node 24, npm
  exact-pinned dependencies, and committed lockfile.
- ESLint 9 flat config, Prettier 3, TypeScript checking, knip, Vitest,
  Playwright, `quality`, and `quality:ci`.
- Zod-based environment validation through `src/instrumentation.ts`.
- Structured JSON logger.
- Typed pillar catalog across technology, engineering, business, science,
  health, personal growth, finance, society, creative media, and lifestyle
  categories.
- Server-rendered dashboard shell and `GET /api/health`.
- Security response headers, `.env.example`, gitleaks secret scan in CI, and
  npm audit gate.
- Multi-stage Docker build producing a standalone server, non-root container
  user, `HEALTHCHECK`, and Docker Compose.
- GitHub Actions workflow for quality, secret scan, and Docker build.
- README, PLAN, CHANGELOG, AGENTS, CLAUDE, GitHub Copilot instructions, and
  Cursor rules.
