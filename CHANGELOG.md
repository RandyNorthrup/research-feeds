# Changelog

All notable changes to this project are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file records **real, applied** changes only. Planned work lives in [PLAN.md](PLAN.md).

## [Unreleased]

### Changed

- **PLAN:** resolved Milestone 2+ product decisions (2026-06-08) — hourly ingestion,
  30-day retention, RSS as the active source, Bluesky adapter ships disabled (no account),
  and OpenAI enrichment moved **into scope** as Milestone 5 (optional, default off).
- **Docs:** README documents resuming on a fresh machine.
- **CI:** regenerated `package-lock.json` (clean install) to satisfy `npm ci`; replaced the
  gitleaks action with a deterministic filesystem scan. Full CI pipeline (quality + docker
  build + secret scan) is green on GitHub.

## [0.1.0] — 2026-06-08

Milestone 1 — Foundation & quality gates.

### Added

- **Project foundation:** Next.js 16 (App Router) + React 19 + TypeScript 6 (strict),
  Node 24, npm with exact-pinned dependencies and committed lockfile.
- **Quality tooling:** ESLint 9 flat config (type-aware, zero-warning lint; pinned to 9.x
  because ESLint 10 is incompatible with `eslint-config-next`'s bundled React plugin — see
  PLAN.md §5), Prettier 3,
  `tsc --noEmit` typecheck, knip dead-code/unused-dependency detection, Vitest 4
  (unit/integration), Playwright (e2e). Aggregate `quality` and `quality:ci` scripts.
- **Environment validation:** Zod-based `parseEnv`/`getEnv` (`NODE_ENV`, `PORT`,
  `LOG_LEVEL`), validated at startup via `src/instrumentation.ts`; fails fast on
  misconfiguration.
- **Structured logger:** level-gated JSON logger writing to stdout/stderr.
- **Pillar catalog:** 70+ typed topic pillars across 10 categories
  (Technology, Software & Engineering, Business & Industry, Science, Health & Wellness,
  Personal Growth, Finance & Markets, Society & Culture, Creative & Media, Lifestyle),
  each with keywords for future no-AI classification.
- **UI/API:** server-rendered catalog/status page and `GET /api/health` liveness endpoint.
- **Security:** security response headers on every route; `.env.example`; gitleaks secret
  scan in CI; `npm audit` gate.
- **Docker:** multi-stage build producing the Next.js standalone server, running as a
  non-root user with a container `HEALTHCHECK`; `docker-compose.yml`.
- **CI:** GitHub Actions workflow running the full quality suite, secret scan, and Docker
  build.
- **Documentation:** `README.md`, `PLAN.md` (assumptions, decisions, milestones M1–M4 with
  certification checklists), and agent instruction files (`AGENTS.md`, `CLAUDE.md`,
  `.github/copilot-instructions.md`, `.cursor/rules/`).

### Notes

- Ingestion (RSS + Bluesky), the dashboard, and authentication are **not** implemented in
  this release; they are scoped in PLAN.md (Milestones 2–4).
- Twitter/X is intentionally excluded from the initial source set (reliable access
  requires a paid API plan); a pluggable source-adapter design allows adding it later.
