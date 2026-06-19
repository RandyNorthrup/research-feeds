# Integration tests

Integration tests cover persistence, source seeding, feed export, article-share
cleanup, and source-scan behavior around official research sources.

`npm run test:integration` runs Vitest against `tests/integration/**/*.test.ts`
with temporary SQLite databases and local fixtures where needed.
