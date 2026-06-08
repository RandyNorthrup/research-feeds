# GitHub Copilot instructions — In The Know

Authoritative rules: [AGENTS.md](../AGENTS.md). Roadmap & gates: [PLAN.md](../PLAN.md).

Self-hosted curation dashboard. Next.js 16 / React 19 / TypeScript 6 (strict) / Node 24 /
SQLite (from Milestone 2). Currently at Milestone 1 (foundation only — no ingestion,
dashboard, or auth yet). Never suggest or document features that do not exist.

When generating code:

- Prefer named/typed constants, enums, and literal unions over magic numbers/strings.
- No dead code, unused exports/files/dependencies, silent fallbacks, fake implementations,
  or placeholder production code. No mock data outside tests.
- No broad `any`, unchecked casts, or suppressed lint/type errors without an inline
  justification tracked in PLAN.md.
- Do not introduce a dependency before code consumes it; verify version, compatibility, and
  security first.
- Never emit secrets; validate environment input with Zod; keep `npm audit` and gitleaks clean.
- Follow Prettier + the flat ESLint config; lint runs with zero warnings allowed.

Before considering work complete, it must pass `npm run quality:ci` and keep
README / PLAN / CHANGELOG accurate (CHANGELOG records real changes only).
