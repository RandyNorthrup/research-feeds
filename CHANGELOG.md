# Changelog

All notable applied changes are documented here.

## [Unreleased]

### Added

- Public RSS/Atom ingestion with source seeding, source health, ingestion logs,
  canonical URL dedupe, item retention pruning, and `/api/ingest`.
- Seeded public source coverage across RSS/Atom, Reddit `.rss`, Bluesky public
  profile RSS, arXiv RSS, Hacker News, GitHub, YouTube, and public website
  feeds, with at least five seeded sources per area of interest and at least two
  non-Reddit feeds per area.
- Expanded the researched source catalog to 370 seeded feeds, including 152
  non-Reddit direct feeds across official, publisher, journal, industry, and
  specialist sites.
- Owner-managed source CRUD, source test fetches, enable/disable/hide controls,
  OPML import/export, HTML feed discovery, per-source cooldown/backoff,
  source-quality scoring, and source suggestions.
- Dynamic personal dashboard with collapsible checkbox area-of-interest filters, manual
  refresh, source health, deterministic ranking, save/hide/more/less feedback,
  favorite area lists, mute rules, Saved For Later, Settings, and Status tabs.
- Feed and Saved For Later page-size controls for 10, 20, 50, 100, 500, and
  1000 items, paginated browsing, keyword search, and removable keyword chips.
- Select all and Clear all area-of-interest controls.
- Save-in-place behavior that moves articles to Saved For Later without leaving
  the feed and keeps saved articles out of the main feed.
- Settings controls for daily refresh time/timezone, OpenAI API key entry,
  stored-key clearing, and keyword area fallback with automatic no-key
  behavior plus manual override.
- Optional OpenAI Responses API area-of-interest classification with schema-validated
  scores, confidence, valid area slugs, "why shown", prompt-version records,
  token-usage records, estimated cost records, retry/backoff, and `/api/ai/curate`.
- OpenAI API key connection testing; item-level AI summary buttons appear only
  after a configured key has a successful test and disable once a summary exists.
- On-demand article TLDR summaries with fetched article text, stored summary
  state, cached summary reuse, and feed-style email share drafts with article
  links.
- Item-level HTML export from each feed card action row.
- Maintenance tooling: SQLite backup creation, backup retention pruning, backup
  history, restore verification, offline restore script, database
  optimize/VACUUM route, runtime metrics, and a dedicated Docker backup volume.
- Security/performance tooling: nonce-based CSP and Lighthouse
  Performance/Accessibility/Best-Practices gate.
- Local gitleaks secret scanning over Git candidate files, package script
  wiring, and CI reuse.
- Docker supervisor that runs the standalone web server and cron worker in one
  localhost-bound container.
- Test coverage across unit, integration, production-server e2e,
  skipped-by-default live OpenAI curation and article summary e2e, and
  Lighthouse.

### Changed

- README command and Docker documentation now states production-build
  prerequisites, secret-scan prerequisites, restore command syntax, and
  persistent volume requirements for plain `docker run`.
- Docker Compose binds the dashboard to `127.0.0.1:3000`.
- Scheduled ingestion now runs once daily using the configured refresh time and
  IANA time zone.
- OpenAI area-of-interest classification runs automatically after feed refresh and
  scheduled ingestion when the OpenAI key has a successful test.
- Form/API redirects use the request host and preserve the active tab where
  relevant.
- Area filters use left-aligned checkboxes and collapsible categories.
- Feed status now uses compact footer metrics instead of chips, without
  showing the app version.
- Latest ingestion and latest AI run status moved into the footer, including
  found/new item counts, scored item count, model, token usage, and estimated
  cost when recorded.
- Footer status metrics use one compact right-aligned label/value/detail
  treatment, show total result counts instead of page ranges, and avoid app
  version text.
- Feed page-size changes apply immediately from the selector, keyword chips live
  inside the search entry, the page-size selector sits on the left side of the
  Clear keywords row, previous/next pagination controls are uniform and live
  below the result list, and pagination shows `results x-y of z` ranges.
- Saved For Later now uses the same keyword/page-size filter box and bottom
  pagination behavior as the feed.
- Feed item area chips now use stable color-coded text and borders so different
  areas are easier to scan quickly.
- Feed tabs and feed filters stay pinned while scrolling, and the sidebar now
  stretches between the tab line and fixed footer without leaving a footer gap.
- Keyword fallback is controlled by one auto-saving checkbox instead of duplicate
  classification/automatic action buttons.
- Settings are grouped by status, automation, AI/sharing, source management, and
  filtering with contextual tooltips for unclear controls.
- Form-result notices now render as toast notifications instead of inline
  notice blocks.
- Status was revamped into a dynamic operations dashboard with overview status
  tiles, grouped database/source actions, collapsible recent activity,
  tighter metrics/quality detail panels, a prioritized source review queue, and
  a collapsed all-source record list.
- Toast result notifications now preserve the user's scroll position after form
  redirects.
- Button, tab, status, and control typography now share the same sidebar-derived
  font family, size, and category-weight style instead of mixed label treatments.
- Page headings, section headings, subsection headings, body copy, and control
  weights now use shared typography tokens.
- Dashboard shell now spans the viewport width with unified spacing tokens.
- Refresh feeds lives in the Curated Feed header on the right side.
- Curate and summary controls use tested-key state instead of showing for an
  unverified key.
- Article TLDR cards no longer expose per-summary HTML export; export now lives
  in each feed item action row.
- Feed action buttons now use uniform sizing, and the sidebar scrollbar is
  clipped inside the sidebar radius so it does not overlap the rounded corner.
- More/Less Like This feed actions now use Icons8 thumbs-up/down icons.
- Feed item action buttons now align from the right.
- Footer no longer links app health; it now shows OpenAI API connection status
  and links to Settings.
- Feed item export now lives with the feed card action buttons and exports only
  that item as HTML.
- Feed filters now show total feed/saved counts beside the items-per-page
  selector.
- Secondary and feed-card action button text now uses the same active-link blue
  color token while preserving readable dark-mode contrast.
- Latest AI footer status ignores later no-op skipped runs when a real AI run
  exists, preventing stale cap-reached messages from taking over the footer.
- Feed ingestion now fetches XML directly, avoids same-host request bursts, and
  honors `Retry-After` cooldowns for rate-limited sources.
- Added weekly GPT-5.5/high-reasoning source scans with OpenAI web search,
  validated pending suggestions, source-scan audit rows, Settings/Status run
  controls, and Docker cron scheduling.
- Weekly source scans now ask GPT-5.5 to assess enabled sources with repeated
  local fetch failures; local guards pause seeded sources or remove
  owner-managed sources only after the repeated-failure threshold is met.
- AI curation routes require a successful OpenAI key test before making provider
  requests.
- Runtime cleanup keeps key-tested curation as the only AI switch, removes stale
  test/runtime wiring, and keeps existing SQLite databases compatible with the
  current migration names.
- The app accent color is `#0e72b5`.
- `npm run quality` includes the integration suite.
- `npm run quality:ci` includes audit, gitleaks secret scanning, Playwright e2e,
  and Lighthouse.
- Playwright e2e uses an isolated production server on port `3100` by default.

### Verified

- `npm run quality:ci` passed on 2026-06-19: format, lint, typecheck,
  deadcode, 49 unit tests, 17 integration tests, build, high-severity audit,
  gitleaks with no leaks, 17 production e2e tests with 2 live OpenAI tests
  skipped by default, and Lighthouse.
- Lighthouse on 2026-06-19 excluded SEO and scored Performance 99,
  Accessibility 100, Best-Practices 100.
- `docker compose build`, `docker compose up -d`, `docker compose ps`, and
  `GET http://127.0.0.1:3000/api/health` passed on 2026-06-19 against the
  rebuilt `in-the-know:latest` image.
- Rendered Playwright QA on 2026-06-19 covered feed desktop light, status
  desktop light, and feed mobile dark; no console errors, no horizontal
  overflow, no footer overlap, sticky feed controls pinned at top, sidebar clear
  of footer, and sampled text contrast above 4.5:1.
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
