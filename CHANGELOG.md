# Changelog

All notable applied changes are documented here.

## [Unreleased]

### Added

- SQLite-backed public RSS/Atom ingestion with source seeding, dedupe, keyword pillar tagging, source health, ingestion run logs, item retention pruning, and `/api/ingest`.
- Seeded public sources across RSS/Atom, Reddit `.rss`, Bluesky public profile RSS, arXiv RSS, Hacker News, GitHub, YouTube, and public website feeds.
- Owner-managed source CRUD, source test fetches, enable/disable/remove controls, OPML import/export, HTML feed discovery, per-source cooldown/backoff, source-quality scoring, and source suggestions.
- Dynamic personal dashboard with pillar filters, manual refresh, source health, deterministic ranking, save/hide/more/less feedback, favorite pillar lists, mute rules, and saved reading queue.
- Optional OpenAI Responses API curation with schema-validated scores, summaries, key points, "why shown", confidence, risk flags, story clusters, daily briefs, content ideas, prompt-version records, token-usage records, estimated cost records, and `/api/ai/curate`.
- AI quality tooling: local eval fixtures, persisted eval runs, `/api/ai/evals`, retry/backoff for retryable provider failures, prompt comparison, brief history, local token-vector similarity, and Markdown draft-bundle export.
- Maintenance tooling: SQLite backup creation, backup retention pruning, backup history, restore verification, offline restore script, database optimize/VACUUM route, runtime metrics, and a dedicated Docker backup volume.
- Security/performance tooling: nonce-based CSP and Lighthouse Performance/Accessibility/Best-Practices gate.
- Docker supervisor that runs the standalone web server and cron worker in one container.
- Docker runtime fixes for `node-cron` availability and non-root SQLite data/backup mount ownership.
- Test coverage across unit, integration, production-server e2e, skipped-by-default live OpenAI/feed e2e, and Lighthouse.

### Changed

- Docker Compose binds the dashboard to `127.0.0.1:3000`.
- The scheduled worker runs AI curation after feed ingestion when `AI_CURATION_ENABLED=true`.
- `npm run quality` includes the integration suite.
- `npm run quality:ci` includes audit, Playwright e2e, and Lighthouse.
- Form/API redirects use the request host instead of the internal `0.0.0.0` bind address.
- `package-lock.json` is generated for clean `npm ci`.
- CI uses a deterministic gitleaks filesystem scan.
- Pillar sidebar labels narrow the feed to one pillar, with separate add/remove controls for
  multi-pillar filtering.
- AI dashboard controls and generated AI sections are hidden by default behind `AI_UI_ENABLED`.
- Saved articles now move in place to a Saved For Later tab without feed navigation, stay out of
  the curated feed, and can be unsaved or hidden from that tab.

### Verified

- `PORT=3060 npm run quality:ci` passed on 2026-06-18.
- Live OpenAI/feed smoke passed on 2026-06-18: 18 sources attempted, 14 succeeded, 290 items retrieved, 11 AI-scored items, 4 story clusters, 1 daily brief.
- Docker Compose build/start/health check passed on 2026-06-18.

## [0.1.0] — 2026-06-08

### Added

- Next.js 16 App Router, React 19, TypeScript 6 strict mode, Node 24, npm exact-pinned dependencies, and committed lockfile.
- ESLint 9 flat config, Prettier 3, TypeScript checking, knip, Vitest, Playwright, `quality`, and `quality:ci`.
- Zod-based environment validation through `src/instrumentation.ts`.
- Structured JSON logger.
- Typed pillar catalog across technology, engineering, business, science, health, personal growth, finance, society, creative media, and lifestyle categories.
- Server-rendered status page and `GET /api/health`.
- Security response headers, `.env.example`, gitleaks secret scan in CI, and npm audit gate.
- Multi-stage Docker build producing a standalone server, non-root container user, `HEALTHCHECK`, and Docker Compose.
- GitHub Actions workflow for quality, secret scan, and Docker build.
- README, PLAN, CHANGELOG, AGENTS, CLAUDE, GitHub Copilot instructions, and Cursor rules.
