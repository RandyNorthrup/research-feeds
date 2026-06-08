# Integration tests

Reserved for Milestone 2 (ingestion engine). Integration tests will exercise the
source adapters against fixture feeds and verify ingestion writes to a temporary
SQLite database.

`npm run test:integration` runs Vitest against `tests/integration/**/*.test.ts`
and passes with no tests until the first one lands here.
