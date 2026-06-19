# Changelog

All notable applied changes are documented here.

## [Unreleased]

### Changed

- Rebranded the app from In The Know to Research Feeds.
- Moved cloned app files and Git metadata up to `/home/randy/GitHub/research-feeds`.
- Replaced the broad public-interest topic catalog with professional research
  disciplines across science, medicine, life sciences, engineering, chemistry,
  materials, environment, and Earth systems.
- Replaced seeded social/news/consumer sources with official scholarly APIs,
  journal feeds, preprint repositories, society publication feeds, and agency
  report feeds.
- Changed the source model from RSS-only thinking to adapter-based sourcing:
  official APIs first, official RSS/Atom feeds second.
- Removed social/non-official source kinds from schema and TypeScript source kind
  definitions.
- Updated source discovery prompt policy to reject social feeds, generic public
  news, magazines, blogs, mirrors, and non-official endpoints.
- Changed article TLDR summaries to use `OPENAI_SUMMARY_MODEL`, defaulting to
  `gpt-5.5`, and expanded the TLDR target to 120-180 words.
- Made the Docker Compose host port configurable with `APP_HOST_PORT`.
- Synchronized project docs with the current Research Feeds scope and passing
  quality gates.
- Hardened mutating API routes with same-origin request checks.
- Changed work-triggering GET endpoints to POST-only JSON/form endpoints.
- Added public DNS and redirect validation for outbound source, discovery, and
  article-summary fetches.
- Removed OpenAI feed-item curation/classification while keeping OpenAI article
  summaries and source discovery.
- Removed app-level OpenAI source-discovery candidate caps.
- Added tolerant RSS parsing for official feeds that include bare ampersands.

### Added

- bioRxiv and medRxiv JSON API ingestion adapters.
- Catalog tests requiring official-source coverage and rejecting old
  social/consumer source hosts.
- Unit coverage for normalizing bioRxiv API records.
- Unit coverage for same-origin mutation guards, public-fetch SSRF checks, and
  malformed official RSS recovery.
