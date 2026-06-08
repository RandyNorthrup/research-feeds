# Agent & Contributor Guide — In The Know

Rules for any human or AI agent working in this repo. These are **non-negotiable**.
Detailed plan and milestone certification live in [PLAN.md](PLAN.md); history in
[CHANGELOG.md](CHANGELOG.md).

## Communication style (status updates)

Use a **caveman / terse** style for chat status updates: short, direct, no filler.
Do **not** trade away technical accuracy, code comments, documentation quality, plans, or
architectural rationale for brevity — terseness applies to status chatter, not to the work.
When reporting progress, include: changed files, gates run, failures, fixes, remaining blockers.

## Code standards

- No unexplained magic numbers/strings/booleans/timeouts. Use named/typed constants, enums,
  literal unions, config objects, or schema-validated config. Idioms like `0`, `1`, `-1`,
  empty array/string, and boolean literals in direct conditions are fine.
- No dead code, no commented-out legacy code, no unused files/exports/deps/config.
- No silent fallbacks, no fake implementations, no placeholder production code.
- No mock data outside test/dev/demo boundaries.
- No broad `any`, unchecked casts, suppressed lint rules, or ignored type errors **unless**
  justified inline with a comment and tracked in PLAN.md.
- No global installs unless explicitly required and documented.
- Add a dependency only with: purpose, current-stable version, compatibility check, and
  security consideration. Record major dependency decisions in PLAN.md. Do **not** install a
  dependency before there is code that consumes it (knip will flag it; it is also a standards
  violation).

## Quality gates (must pass — never bypass)

Run from package scripts:

```
npm run quality      # format:check + lint + typecheck + deadcode + test:unit + build
npm run quality:ci   # quality + security:audit + test:e2e
```

A feature or milestone is **not complete** until all required gates pass and the milestone's
certification checklist in PLAN.md is fully green. Do not weaken a gate (e.g. lower
`--max-warnings`, add knip ignores, loosen tsconfig) to force a pass. If a gate must be
relaxed, justify it inline and record it in PLAN.md.

## Testing rules

- Unit tests: `tests/unit/**/*.test.ts` (Vitest, node env).
- Integration tests: `tests/integration/**/*.test.ts` (Vitest).
- E2E: `tests/e2e/**/*.spec.ts` (Playwright; runs against the production build).
- Every milestone defines required tests in PLAN.md; meet them before certifying.

## Security rules

- Never commit secrets. `.env` is gitignored; document variable **names** in `.env.example`.
- Validate all environment input (Zod) and fail fast.
- Validate/sanitize external input; encode output. Apply least privilege.
- Keep `npm audit` (high) and gitleaks (CI) clean.

## Documentation discipline

- Keep README/PLAN/CHANGELOG synchronized with the code. No false, unverified, or stale claims.
- Update CHANGELOG after meaningful code/config/doc changes — real changes only, never list
  planned work as done.
- Update PLAN status (`DONE`/`IN PROGRESS`/`PLANNED`/`DEFERRED`) honestly. Mark deferred items
  as deferred, never silently drop them.
- Verify README commands still work before marking a task complete.

## Workflow

1. Work milestone by milestone (PLAN.md). Do not skip certification gates.
2. Ask clarifying questions when blocked by a product decision; otherwise make a reasonable,
   **documented** assumption (record it in PLAN.md) only when it carries no product risk.
3. Verify dependency/version compatibility from official sources before installing.
4. Before claiming done: run `quality:ci`, update docs, confirm no dead code / no secrets.
