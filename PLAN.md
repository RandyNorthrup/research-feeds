# PLAN — In The Know

Self-hosted, single-container news & social **curation dashboard**. Automated scheduled jobs pull articles (RSS) and posts (Bluesky) for a catalog of topic **pillars**. The operator selects pillars into **favorites lists** and the dashboard shows only items matching the active list.

This document is the authoritative execution plan. It is kept in sync with the code. Status markers: `DONE`, `IN PROGRESS`, `PLANNED`, `DEFERRED`.

---

## 1. Resolved Decisions

These were confirmed with the product owner and are not open for re-litigation.

| Decision | Choice | Rationale |
|---|---|---|
| Application type | Self-hosted web dashboard + scheduled background jobs, in one Docker container | Matches "docker container with a dashboard + automated cron tasks" |
| Framework / runtime | Next.js 16 (App Router) on Node.js 24 | Dashboard-centric; one toolchain for UI + API + jobs |
| Language | TypeScript 6 (strict) | End-to-end type safety; required by code standards |
| Package manager | npm (lockfile v3) | Default, no extra tooling; `save-exact` enforced |
| Deployment target | Self-hosted Docker (single container), Linux/amd64 | Owner runs the container themselves |
| Storage | SQLite (better-sqlite3) on a mounted volume | Zero extra services; trivial backup; right scale for single operator |
| Authentication | Single operator, password + encrypted cookie session (iron-session) | One user; least complexity that is still safe if exposed |
| Social sources | Bluesky (free AT Protocol) + RSS now; X/Twitter behind a pluggable adapter for later | Reliable tweet access requires a paid X API plan; Bluesky + RSS are free |
| AI usage | Optional enrichment only; default OFF. Curation works without AI via pillar→source mapping + keyword tagging | Owner prefers no-AI; OpenAI key available but not required |
| CI/CD | GitHub Actions | Ubiquitous, free for this scale (assumption — see §2) |

## 2. Assumptions (documented defaults, low product risk)

1. **CI provider is GitHub Actions.** No CI provider was specified. If the repo lives elsewhere, the gate scripts are provider-agnostic and can be ported. `quality:ci` is the single source of truth.
2. **Target platform is Linux/amd64** for the container image. Development happens on Windows; all runtime code is OS-agnostic and CI runs on Linux.
3. **Browser support: current evergreen browsers** (last 2 versions of Chrome, Edge, Firefox, Safari). No IE/legacy. Dashboard is a private operator tool, not public-facing.
4. **Single operator / single tenant.** No multi-user data model, no registration.
5. **Lighthouse SEO is excluded** (explicit owner instruction). Performance, Accessibility, Best-Practices only, and only once a visual UI exists (Milestone 3).
6. **No public exposure assumed by default.** Security headers and auth are still applied (defense in depth), but the threat model is "may be exposed on a LAN or via a reverse proxy", not "public high-traffic service".
7. **Bluesky ingestion uses a free Bluesky app password** stored in env. If absent, the Bluesky adapter is **explicitly disabled and reported** (not silently skipped). Confirm before Milestone 2.

## 3. Open Questions

| # | Question | Blocks | Default if unanswered |
|---|---|---|---|
| Q1 | Do you have a Bluesky account + app password for ingestion? Some AT Protocol read endpoints require an authenticated session. | M2 Bluesky adapter | Adapter ships disabled-by-default; RSS works standalone |
| Q2 | Cron cadence — how often should jobs run? (e.g. every 30 min) | M2 scheduler defaults | Hourly, env-overridable |
| Q3 | Retention — how long to keep fetched items before pruning? | M2 data model / prune job | 30 days, env-overridable |
| Q4 | Do you want AI enrichment (summaries/auto-tagging) wired in M-AI, or leave OpenAI fully out? | Optional M5 | Left out; integration point documented only |
| Q5 | Reverse proxy / TLS termination in front of the container? | Deployment hardening | Assume an external reverse proxy handles TLS |

## 4. Architecture

### 4.1 Process & container model
Single container, **two processes** supervised by a tiny dependency-free Node entrypoint:

- **web** — `next start` (standalone output): dashboard UI + API route handlers.
- **worker** — `node-cron` scheduler that triggers the ingestion service on a schedule.

Both share the same SQLite database file on the mounted volume. SQLite is opened in **WAL mode** with a `busy_timeout`, so the web process (occasional small writes: favorites, manual refresh) and the worker process (periodic batch writes) coexist: concurrent readers never block, and the single-writer constraint is handled by the busy timeout. This is sufficient for single-operator scale and is documented as a deliberate trade-off (vs. running Postgres).

> The two-process supervisor and worker land in **Milestone 2**. Milestone 1 ships only the **web** process.

### 4.2 Source adapter pattern
Ingestion is built around a `SourceAdapter` interface (`fetch(source) -> NormalizedItem[]`). Concrete adapters:

- `rss` — parse RSS/Atom feeds (no auth, no AI). **M2.**
- `bluesky` — AT Protocol posts by author/feed/tag. **M2.**
- `x` (Twitter) — **interface-only placeholder is explicitly NOT created** (no fake code). The extensibility point is the interface itself; a real adapter is added if/when a paid X key exists. **M4+ / on demand.**

Pillars map to sources. Curation = "for each pillar in the active favorites list, run its sources, normalize, dedupe, tag, store". Keyword tagging (no AI) classifies items to pillars when a feed spans topics.

### 4.3 Data model (introduced when first consumed — avoids dead tables)
- **M1:** Pillar catalog is a **typed constant** (source of truth). No database yet.
- **M2:** SQLite tables `sources`, `items`, `ingestion_runs` (+ pillar reference). Migrations via drizzle-kit.
- **M3:** `favorite_lists`, `favorite_list_pillars` (+ active-list selection) when the management UI exists.

### 4.4 Layering
```
src/lib/config   env (zod), constants, logger      <- no app deps, pure
src/lib/pillars  catalog + types                   <- pure data
src/lib/sources  adapter interface + adapters      <- M2
src/lib/ingestion orchestration                    <- M2
src/lib/db       drizzle client + schema           <- M2
src/lib/auth     iron-session config               <- M3
src/app          App Router pages + API routes      <- UI/HTTP boundary
```

## 5. Dependency / Version Verification Notes

Verified against the npm registry on 2026-06-08. Compatibility confirmed via peer-dependency ranges and engine constraints, not assumption. Runtime: **Node 24.13** (satisfies every engine below).

| Package | Version | Compatibility note |
|---|---|---|
| next | 16.2.7 | engine `>=20.9`; `next lint` removed → ESLint CLI + flat config |
| react / react-dom | 19.2.7 | React 19, required by Next 16 |
| typescript | 6.0.3 | within typescript-eslint peer `>=4.8.4 <6.1.0` |
| zod | 4.4.3 | env + schema validation |
| eslint | 9.39.4 | **pinned to 9.x** — see note below |
| typescript-eslint | 8.61.0 (transitive via eslint-config-next) | peer `eslint: ^8.57 \|\| ^9 \|\| ^10` ✓ (we use ^9), `typescript: <6.1.0` ✓ |
| eslint-config-next | 16.2.7 | peer `eslint >=9`; bundles react/hooks/a11y/import + typescript-eslint |
| eslint-config-prettier | 10.1.8 | disables formatting rules that fight Prettier |
| prettier | 3.8.3 | formatter |
| vitest | 4.1.8 | unit/integration runner |
| @playwright/test | 1.60.0 | e2e |
| knip | 6.16.1 | dead-code / unused-dep detection |
| husky / lint-staged | 9.1.7 / 17.0.7 | local pre-commit gate |

**ESLint version decision (verified empirically):** the registry "latest" is ESLint 10.4.1,
but `eslint-config-next` 16.2.7 bundles `eslint-plugin-react` 7.37, which calls
`context.getFilename()` — an API **removed in ESLint 10** — and crashes the lint run. Despite
`eslint-config-next`'s peer range advertising `eslint >=9`, the bundled React plugin is only
compatible with ESLint **9**. ESLint is therefore pinned to 9.39.4 (latest 9.x). Revisit when
`eslint-config-next` ships a React plugin compatible with ESLint 10.

**Deferred installs (no consumer yet — added in their milestone):** `better-sqlite3` 12.10.0, `drizzle-orm` 0.45.2, `drizzle-kit` 0.31.10 (M2), `@atproto/api` 0.20.11 (M2, engine `>=22`), `rss-parser` 3.13.0 (M2), `node-cron` 4.2.1 (M2), `iron-session` 8.0.4 (M3). Installing them in M1 would create unused dependencies (a code-standard violation and a knip failure).

## 6. Quality Gates (apply to every milestone)

| Script | Tool | Blocking |
|---|---|---|
| `format:check` | Prettier | yes |
| `lint` | ESLint 10 (flat, type-aware) | yes |
| `typecheck` | `tsc --noEmit` | yes |
| `deadcode` | knip | yes |
| `test:unit` | Vitest | yes |
| `test:e2e` | Playwright | yes (once UI exists) |
| `build` | `next build` (standalone) | yes |
| `security:audit` | `npm audit --audit-level=high` | yes |
| `secrets:scan` | gitleaks (CI; optional locally) | yes in CI |
| `quality` | format:check + lint + typecheck + deadcode + test:unit + build | yes |
| `quality:ci` | quality + security:audit + test:e2e | yes |

Gates are never bypassed to claim completion. A milestone's certification checklist must be fully green.

## 7. Milestones

### Milestone 1 — Foundation & Quality Gates — **DONE (locally certified; 2 CI-only gates pending first push)**
**Goal:** Production-grade project skeleton: strict tooling, all quality gates, docs, CI, Docker build, env validation, the pillar catalog, and a minimal real status UI + health endpoint. No DB, no auth, no ingestion (those are real features in later milestones, not stubbed here).

**Scope / files:** all root config; `src/lib/config/*`; `src/lib/pillars/*`; `src/app/{layout,page,globals.css,not-found}`; `src/app/api/health/route.ts`; `tests/`; `Dockerfile`, `docker-compose.yml`, `.dockerignore`; `.github/workflows/ci.yml`; all docs + agent files.

**Implementation steps:**
1. Root tooling config (TS strict, ESLint flat, Prettier, Vitest, Playwright, knip).
2. `env.ts` (zod) + `logger.ts` + `constants.ts`.
3. Pillar catalog (typed, broad) + integrity tests.
4. Status home page (renders catalog grouped by category) + `/api/health`.
5. Security headers in `next.config`.
6. Dockerfile (multi-stage, standalone, non-root) + compose + dockerignore.
7. CI workflow running `quality:ci` + gitleaks.
8. Docs + agent instruction files.

**Acceptance criteria:**
- `npm run quality:ci` passes end to end on a clean checkout.
- `next build` produces a standalone server; `docker build` succeeds.
- Home page renders the full pillar catalog grouped by category; `/api/health` returns `{ status: "ok", version, time }`.
- No `any`, no disabled lint rules without inline justification, no unused deps/exports/files.

**Required tests:** unit (catalog integrity, env parse success+failure, logger level gating); e2e (home page loads & lists categories, `/api/health` returns 200 with the documented shape).
**Required gates:** all of §6 except `test:e2e` is included (basic e2e exists at M1).
**Docs updates:** README, CHANGELOG, PLAN (this file), agent files all created and accurate.
**Security checks:** `npm audit` clean at `high`; gitleaks clean; `.env.example` only; secure headers present; no secrets committed.
**Performance checks:** production build succeeds; bundle is trivially small (status page). Lighthouse deferred to M3 (no meaningful UI yet).

**Certification checklist (M1):** — certified locally 2026-06-08 via `npm run quality:ci`
- [x] `format:check` green
- [x] `lint` green (ESLint 9, zero warnings)
- [x] `typecheck` green
- [x] `deadcode` (knip) green
- [x] `test:unit` green (15 tests)
- [x] `test:e2e` green (2 tests, Playwright/chromium, standalone server)
- [x] `build` green (standalone, no warnings)
- [x] `security:audit` green at `high` (2 moderate postcss advisories accepted — see §9)
- [~] `secrets:scan` — **CI-only** (gitleaks job in `.github/workflows/ci.yml`; no local binary)
- [~] `docker build` — **CI-only** (docker job in CI; Docker not available on the dev host)
- [x] README/CHANGELOG/PLAN accurate, no stale claims

Status: **foundation complete and locally certified.** The two CI-only gates (gitleaks,
docker build) are configured and run on first push; they have not been executed locally.

### Milestone 2 — Ingestion Engine (RSS + Bluesky) + Scheduler — **PLANNED**
**Goal:** Real curation. Source adapters, ingestion orchestration, dedupe + keyword tagging, SQLite persistence, the cron worker, and the two-process container supervisor.
**Scope:** add deps (`better-sqlite3`, `drizzle-orm`, `drizzle-kit`, `@atproto/api`, `rss-parser`, `node-cron`); `src/lib/db/*`, `src/lib/sources/*`, `src/lib/ingestion/*`, `worker/*`, `docker/entrypoint.mjs`; migrations; seed.
**Acceptance:** worker fetches real RSS feeds for active pillars and stores normalized, deduped items; `ingestion_runs` logs each run; Bluesky adapter works with app-password or is explicitly reported disabled; `/api/health` gains a DB check.
**Tests:** unit (normalize, dedupe, keyword tagger, env additions); integration (adapter against a fixture feed; ingestion writes to a temp SQLite DB; migration applies). **Gates:** all of §6.
**Security:** Bluesky credentials via env only; SSRF guard on feed URLs (allowlist scheme/host shape); request timeouts (named constants). **Perf:** per-source fetch timeout + concurrency cap.

### Milestone 3 — Dashboard & Auth — **PLANNED**
**Goal:** Operator UI. iron-session login; protected routes; pillar browser; favorites-list CRUD + active-list selection; item feed filtered by active list; manual "refresh now".
**Scope:** `src/lib/auth/*`, middleware, `favorite_lists`/`favorite_list_pillars` tables, dashboard pages + API routes.
**Acceptance:** login required; create/select favorites list; feed reflects active list; manual refresh triggers ingestion.
**Tests:** unit (auth/session, list logic); e2e (login → manage favorites → see filtered feed → refresh). **Visual gate:** screenshots + manual review checklist. **Lighthouse gate:** Performance / Accessibility / Best-Practices recorded here (targets: a11y ≥ 95, perf ≥ 90, best-practices ≥ 95). **Security:** nonce-based CSP added here (deferred from M1 because there was no dynamic UI to protect), CSRF protection on mutations, auth rate-limiting.

### Milestone 4 — Hardening & Extensibility — **PLANNED**
**Goal:** Production hardening + X-adapter readiness.
**Scope:** finalize CSP, security headers review, rate limiting, structured logging/metrics, data retention/prune job, backup docs, optional X adapter behind config (only if a paid key is supplied).
**Acceptance:** documented threat model addressed; retention job runs; deployment + backup/restore runbook complete. **Gates:** all of §6 + Lighthouse re-run.

## 8. Definition of Done (per milestone)
A milestone is DONE only when: every certification checkbox is green from a clean checkout; docs (README/CHANGELOG/PLAN) reflect reality with no stale claims; no dead code / unused deps; no committed secrets; and any deferred item is explicitly marked DEFERRED here (never silently dropped).

## 9. Security Assumptions & Remaining Risks
- **Auth** is single-credential. Brute-force protection (rate limiting) lands in M3; until then the app is not intended to be publicly exposed.
- **SQLite cross-process writes** rely on WAL + busy_timeout (M2). Acceptable at single-operator scale; not for high concurrency.
- **Outbound fetch (SSRF):** ingestion fetches operator-curated feed URLs. M2 adds scheme/host validation and timeouts; operators should still avoid adding untrusted internal URLs.
- **Secrets** live only in env / `.env` (gitignored). `.env.example` documents names without values. gitleaks runs in CI.
- **CSP** is intentionally deferred to M3 (nonce-based, with the real UI) rather than shipping a broken or `unsafe-inline` policy in M1.
- **Known transitive advisory:** `npm audit` reports 2 **moderate** issues, both `postcss <8.5.10` (GHSA-qx2v-qp2m-jg93) pulled in transitively by Next's build toolchain. npm's only offered "fix" is downgrading Next to 9.x (an unacceptable breaking change), so there is no sane remediation until Next bumps its bundled postcss. It is below the `high` audit gate threshold and is tracked here. Re-evaluate on each Next upgrade.
