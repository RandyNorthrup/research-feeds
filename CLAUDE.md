# CLAUDE.md

Project-local guidance for Claude Code. The authoritative contributor rules are in
[AGENTS.md](AGENTS.md). Current product state and certification are in [PLAN.md](PLAN.md).

## Product

Research Feeds is a local curation dashboard for official research publications, journals, preprints, scholarly APIs, and professional source endpoints. It stores items in SQLite and presents a private research feed by discipline.

Current stack: Next.js 16, React 19, TypeScript 6 strict mode, Node 24, SQLite, Docker, Vitest, Playwright, and Lighthouse.

Current app: official source ingestion, adapter-based APIs/feeds, dashboard, source health, source quality, feedback, favorites, mute rules, OPML import/export, endpoint discovery, source suggestions, Docker worker, optional OpenAI discipline classification and article TLDR summaries, backup, restore verification, metrics, and nonce CSP.

## Communication

Caveman/terse status updates: short, direct, no filler. Keep code comments, documentation, tests, and architectural rationale precise.

Report changed files, gates run, failures, fixes, and blockers.

## Hard Rules

- Named/typed constants over magic values.
- No dead code, unused exports/files/deps, silent fallbacks, fake implementations, placeholder code, or mock data outside tests.
- No broad `any`, suppressed lint, or ignored type errors without inline justification tracked in PLAN.md.
- Add dependencies only with a consuming implementation and documented purpose, compatibility, and security review.
- Never commit secrets. Validate env with Zod. Keep audit and `npm run security:secrets` clean.

## Gates

```bash
npm run quality
npm run quality:ci
```

`quality` runs format, lint, typecheck, deadcode, unit, integration, and build.
`quality:ci` adds audit, gitleaks secret scanning, Playwright e2e, and Lighthouse.

Keep README, PLAN, and CHANGELOG current with the code.
