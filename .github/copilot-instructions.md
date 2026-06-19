# GitHub Copilot Instructions — In The Know

Authoritative rules: [AGENTS.md](../AGENTS.md). Current product state and certification:
[PLAN.md](../PLAN.md).

In The Know is a personal home-desktop Docker curation dashboard. Stack: Next.js 16,
React 19, TypeScript 6 strict mode, Node 24, SQLite, Docker, Vitest, Playwright, and
Lighthouse.

Current app capabilities include public-feed ingestion, dashboard, source health, source
quality, feedback, favorites, mute rules, OPML import/export, feed discovery, source
suggestions, Docker worker, optional OpenAI curation and article summaries, item export,
backup, restore verification, metrics, and nonce CSP.

When generating code:

- Prefer named/typed constants, enums, and literal unions over magic numbers/strings.
- No dead code, unused exports/files/dependencies, silent fallbacks, fake implementations,
  placeholder production code, or mock data outside tests.
- No broad `any`, unchecked casts, or suppressed lint/type errors without inline
  justification tracked in PLAN.md.
- Do not introduce a dependency before code consumes it; verify version, compatibility, and
  security first.
- Never emit secrets; validate environment input with Zod; keep `npm audit` and
  `npm run security:secrets` clean.
- Follow Prettier and the flat ESLint config; lint runs with zero warnings allowed.

Completion requires `npm run quality:ci` and current README / PLAN / CHANGELOG entries.
