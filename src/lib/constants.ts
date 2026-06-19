/**
 * Application identity constants.
 *
 * `APP_VERSION` is duplicated from package.json deliberately so it can be
 * imported by client/server code without bundling package.json. A unit test
 * (`tests/unit/version.test.ts`) asserts the two stay in sync, so the value
 * cannot silently drift.
 */
export const APP_NAME = 'Research Feeds';

export const APP_DESCRIPTION =
  'Local curation dashboard for official research publications, journals, preprints, and scholarly sources.';

export const APP_VERSION = '0.1.0';
