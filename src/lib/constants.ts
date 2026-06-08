/**
 * Application identity constants.
 *
 * `APP_VERSION` is duplicated from package.json deliberately so it can be
 * imported by client/server code without bundling package.json. A unit test
 * (`tests/unit/version.test.ts`) asserts the two stay in sync, so the value
 * cannot silently drift.
 */
export const APP_NAME = 'In The Know';

export const APP_DESCRIPTION =
  'Self-hosted curation dashboard for news and social posts, organized by topic pillar.';

export const APP_VERSION = '0.1.0';
