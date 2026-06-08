# In The Know

Self-hosted **curation dashboard**. Scheduled background jobs pull articles (RSS) and
social posts (Bluesky) for a catalog of topic **pillars**. You pick pillars into
**favorites lists**, and the dashboard shows only items matching the active list.

> **Status: Milestone 1 (Foundation).** This repository currently ships the project
> foundation: strict tooling, full quality gates, CI, a Docker build, the typed pillar
> catalog, a catalog/status page, and a health endpoint. **Ingestion, the dashboard, and
> authentication are not implemented yet** — they are scoped in [PLAN.md](PLAN.md)
> (Milestones 2–4). Nothing below claims a feature that does not exist.

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24 |
| Framework | Next.js 16 (App Router, React 19) |
| Language | TypeScript 6 (strict) |
| Validation | Zod 4 (environment + schemas) |
| Lint / Format | ESLint 9 (flat, type-aware) + Prettier 3 |
| Dead code | knip |
| Tests | Vitest 4 (unit/integration) + Playwright (e2e) |
| Container | Docker (multi-stage, standalone, non-root) |
| CI | GitHub Actions |

Planned for later milestones (not yet installed): SQLite (better-sqlite3) + Drizzle,
`@atproto/api` (Bluesky), `rss-parser`, `node-cron`, `iron-session`, `openai`. See PLAN.md §5.

Confirmed scope (PLAN.md §1): hourly ingestion, 30-day retention, RSS as the active source,
Bluesky adapter **ships disabled** (no account — enable later with a free app password), and
optional OpenAI enrichment in Milestone 5 (default off).

## Requirements

- **Node.js ≥ 22.13** (developed and pinned to 24.13 — see `.nvmrc`).
- **npm** (lockfile committed; `save-exact` enforced).
- **Docker** (optional, for the container build/run).

## Installation

```bash
npm ci          # reproducible install from package-lock.json
cp .env.example .env
```

### Resuming on a fresh machine

```bash
git clone <repo-url> in_the_know && cd in_the_know
nvm use                       # Node 24.13 (see .nvmrc)
npm ci
cp .env.example .env
npx playwright install chromium   # needed for npm run test:e2e
npm run quality:ci            # confirm the foundation is green locally
```

## Development commands

```bash
npm run dev     # start Next.js dev server (http://localhost:3000)
npm run build   # production build (standalone output)
npm run start   # serve the standalone production build (run `npm run build` first)
```

## Test commands

```bash
npm run test            # all Vitest suites
npm run test:unit       # unit tests (tests/unit)
npm run test:integration# integration tests (tests/integration — none yet, passes)
npm run test:e2e        # Playwright e2e (needs: npx playwright install chromium)
npm run test:watch      # Vitest watch mode
```

## Quality gate commands

```bash
npm run format:check    # Prettier check
npm run lint            # ESLint (flat, type-aware), zero warnings allowed
npm run typecheck       # tsc --noEmit
npm run deadcode        # knip: unused files/exports/deps
npm run security:audit  # npm audit (fails at "high")
npm run quality         # format:check + lint + typecheck + deadcode + test:unit + build
npm run quality:ci      # quality + security:audit + test:e2e
```

`npm run quality:ci` is the single aggregate gate; it must pass before any milestone is
certified. Secret scanning (gitleaks) runs in CI (see `.github/workflows/ci.yml`).

## Environment variables

Documented in [`.env.example`](.env.example). Current (Milestone 1) variables:

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | no | `development` | `development` \| `test` \| `production` |
| `PORT` | no | `3000` | Dashboard listen port |
| `LOG_LEVEL` | no | `info` | `debug` \| `info` \| `warn` \| `error` |

Validation happens at startup via `src/instrumentation.ts`; an invalid value fails the
process fast with `EnvValidationError`.

## Project structure

```
.
├─ src/
│  ├─ app/                 # Next.js App Router
│  │  ├─ layout.tsx
│  │  ├─ page.tsx          # catalog / status page
│  │  ├─ globals.css
│  │  └─ api/health/route.ts
│  ├─ instrumentation.ts   # startup: env validation + boot log
│  └─ lib/
│     ├─ config/           # env (zod) + logger
│     ├─ constants.ts
│     └─ pillars/          # catalog + types
├─ scripts/
│  └─ serve-standalone.mjs # stage static assets + run the standalone server
├─ tests/
│  ├─ unit/                # Vitest unit tests
│  ├─ integration/         # reserved (M2)
│  └─ e2e/                 # Playwright specs
├─ Dockerfile, docker-compose.yml
├─ .github/workflows/ci.yml
└─ PLAN.md, CHANGELOG.md, AGENTS.md, CLAUDE.md
```

## Deployment notes

Self-hosted single container. Build and run:

```bash
docker build -t in-the-know .
docker run --rm -p 3000:3000 in-the-know
# or
docker compose up --build
```

The container runs as a non-root user, sets security headers, and exposes a
`HEALTHCHECK` against `/api/health`. TLS is expected to be terminated by a reverse proxy
in front of the container (PLAN.md Q5).

## Security notes

- No secrets in the repo. `.env` is gitignored; `.env.example` documents names only.
- Environment variables are schema-validated at startup.
- Security response headers (`X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`) are applied to
  every route. A nonce-based CSP is deferred to Milestone 3 with the dynamic UI (PLAN.md §9).
- `npm audit` (high) and gitleaks run in CI.

## Troubleshooting

- **`tsc` cannot find Next types / `next-env.d.ts`:** run `npm run build` (or `npm run dev`)
  once to generate it; it is gitignored and regenerated by Next.
- **Playwright e2e fails to launch a browser:** run `npx playwright install chromium`.
- **`npm ci` engine error:** install Node ≥ 22.13 (`.nvmrc` pins 24.13). `engine-strict`
  is enabled in `.npmrc`.

See [PLAN.md](PLAN.md) for the full roadmap and [CHANGELOG.md](CHANGELOG.md) for history.
