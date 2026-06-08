# CLAUDE.md

Project-local guidance for Claude Code. The full, authoritative rules are in
[AGENTS.md](AGENTS.md); the roadmap and milestone certification gates are in
[PLAN.md](PLAN.md). Read both before non-trivial work. This file restates the essentials.

## What this is

Self-hosted, single-container curation dashboard. Scheduled jobs pull RSS articles and
Bluesky posts for a catalog of topic **pillars**, filtered by operator-selected favorites.
Stack: Next.js 16 / React 19 / TypeScript 6 (strict) / Node 24 / SQLite (from M2).

Current state: **Milestone 1 (Foundation)** — tooling, gates, catalog, status page, health
endpoint, Docker, CI. Ingestion / dashboard / auth are later milestones. Do not document or
imply features that do not exist yet.

## Communication

Caveman/terse status updates: short, direct, no filler — but never reduce code-comment,
documentation, or architectural-rationale quality for brevity. Report changed files, gates
run, failures, fixes, blockers.

## Hard rules (see AGENTS.md for the full list)

- Named/typed constants over magic values. No dead code, unused exports/files/deps, silent
  fallbacks, fake/placeholder code, or out-of-test mock data.
- No broad `any` / suppressed lint / ignored type errors without inline justification tracked
  in PLAN.md.
- Do not add a dependency before code consumes it; verify version + compatibility + security
  first and record major choices in PLAN.md.
- Never commit secrets; validate env with Zod; keep audit/gitleaks clean.

## Gates (never bypass)

```
npm run quality        # format:check + lint + typecheck + deadcode + test:unit + build
npm run quality:ci     # + security:audit + test:e2e
```

A milestone is done only when its PLAN.md certification checklist is fully green. Keep
README / PLAN / CHANGELOG accurate and current; CHANGELOG records real changes only.

## Layout

`src/lib/config` (env+logger), `src/lib/pillars` (catalog), `src/app` (UI + API),
`src/instrumentation.ts` (startup env validation), `tests/{unit,integration,e2e}`.
