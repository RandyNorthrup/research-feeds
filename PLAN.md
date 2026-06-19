# PLAN - Research Feeds

Current implementation, refactor plan, and certification record for the local
research-publication curation app.

## Product

Research Feeds is a local dashboard for curating official research publications,
journals, preprints, agency reports, and scholarly source endpoints for
scientific, medical, biological, engineering, chemical, environmental, and
adjacent professional fields.

The app has been refactored from a broad public-feed dashboard into an official
research-source dashboard. "Public" means non-official social/news/blog content
and is out of scope. Publicly reachable official endpoints are still valid.

## Source Architecture Decision

RSS/Atom alone is not the best sourcing model.

Target source order:

1. Official APIs and scholarly indexes when available: PubMed/NCBI E-utilities,
   Europe PMC, Crossref, OpenAlex, DataCite, arXiv, bioRxiv, medRxiv,
   ClinicalTrials.gov, IEEE Xplore, NASA NTRS, and similar official endpoints.
2. Official RSS/Atom feeds for journal tables of contents, society publications,
   repository updates, and agency report feeds when no better API is available.
3. Owner-managed official endpoints added through Settings or OPML.

Current implemented adapters:

- `biorxiv`: official bioRxiv JSON API.
- `medrxiv`: official medRxiv JSON API.
- `arxiv`: official arXiv RSS category feeds.
- `rss`: official RSS publication feeds.
- `atom`: official Atom publication feeds.

Deferred adapters:

- PubMed/NCBI E-utilities.
- Europe PMC.
- Crossref.
- OpenAlex.
- DataCite.
- ClinicalTrials.gov.
- IEEE Xplore where an API key is available.
- NASA NTRS JSON API.

## Current Refactor Scope

Implemented in this session:

- Repo files and Git metadata moved up to `/home/randy/GitHub/research-feeds`.
- App identity changed to Research Feeds.
- Discipline catalog replaced with professional research disciplines.
- Source catalog replaced with official APIs, preprint repositories, journal
  feeds, society feeds, and agency report feeds.
- Article TLDR summaries use `OPENAI_SUMMARY_MODEL`, defaulting to `gpt-5.5`,
  with a larger professional summary target of 120-180 words.
- OpenAI feed-item curation/classification has been removed. Feed ranking uses
  deterministic source/pillar/feedback signals; OpenAI remains for article
  summaries and source discovery.
- Social/consumer/public-news source kinds removed from the database schema and
  TypeScript source kind model.
- bioRxiv/medRxiv JSON API ingestion added as first non-RSS source adapters.
- Catalog tests updated to require official-source coverage and reject social,
  consumer, generic public-news, and old feed kinds.
- Production hardening added same-origin mutation guards, POST-only work
  endpoints, public-DNS/redirect checks for outbound source fetches, and tolerant
  RSS parsing for official feeds with bare ampersands.
- OpenAI source discovery no longer applies an app-level candidate cap. Provider
  limits can still fail visibly.

## Source Policy

Allowed seeded sources:

- Official scholarly APIs.
- Official journal or publisher article feeds.
- Official preprint repository endpoints.
- Official professional society publication feeds.
- Official government/agency technical report or surveillance report feeds.

Rejected seeded sources:

- Reddit, Bluesky, YouTube, Hacker News, GitHub activity feeds, and social
  firehoses.
- Consumer technology sites, general news, magazines, newsletters, and personal
  blogs.
- Scraped mirrors, unofficial aggregators, and content farms.
- Private or paywalled-only endpoints with no metadata/feed/API path.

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
| Source parsing | `rss-parser` plus native JSON API adapters |
| HTML source discovery | `cheerio` |
| OPML | `fast-xml-parser` |
| AI | OpenAI Responses API through `openai` |
| Validation | Zod |
| Quality | Prettier, ESLint, TypeScript, knip, Vitest, Playwright, Lighthouse |

## Quality Gates

Required before claiming completion:

```bash
npm run quality
npm run quality:ci
```

Focused checks used during this refactor:

```bash
npm run test:unit
npm run test:integration
npm run typecheck
```

## Certification

Current refactor certification: local quality passed after the source-model
refactor.

Verified gates:

- `npm run quality` passed after the code refactor.
- `npm run quality:ci` passed after the code refactor.
- Unit: 51 passed.
- Integration: 17 passed.
- E2E: 17 passed; 2 live OpenAI tests skipped when no live key was configured.
- Lighthouse: performance 99, accessibility 100, best practices 100.
- Secret scan found no leaks.
- `npm audit --audit-level=high` passed, with moderate transitive advisories
  still reported in the Next/PostCSS/Lighthouse/OpenTelemetry dependency chain.

Production-hardening certification from the current session:

- `npm run quality:ci` passed after hardening and OpenAI curation removal.
- Unit: 58 passed.
- Integration: 17 passed.
- E2E: 17 passed; 1 live OpenAI summary test skipped when no live key was
  configured.
- Lighthouse: performance 99, accessibility 100, best practices 100.
- Secret scan found no leaks.
- `npm audit --audit-level=high` passed, with the same moderate transitive
  advisories still reported in the Next/PostCSS/Lighthouse/OpenTelemetry
  dependency chain.

Previous upstream certification no longer applies because the product scope,
source catalog, source kinds, and tests changed.

## Next Milestones

### Milestone 1 - Add Scholarly Metadata APIs

- Add PubMed/NCBI E-utilities adapter.
- Add Europe PMC adapter.
- Add Crossref/OpenAlex/DataCite enrichment adapters.
- Normalize DOI/PMID/arXiv/bioRxiv/medRxiv IDs into first-class item metadata.

### Milestone 2 - Research Discovery Quality

- Update weekly source discovery to suggest official APIs first and feeds second.
- Add source freshness, endpoint type, identifier coverage, and discipline
  coverage scoring.
- Add review UI fields for source endpoint type and official evidence URL.

### Milestone 3 - Professional Reading Workflow

- Add filters by source type, publication type, DOI/PMID/arXiv ID presence, and
  discipline.
- Add export formats for citation review and reading queues.
- Improve summaries for abstracts versus full article pages.
