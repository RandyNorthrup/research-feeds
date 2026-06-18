import { getDashboardData, getSourceCatalog } from '@/lib/dashboard/data';
import { getAppSettings, listFavoriteLists, listMuteRules } from '@/lib/dashboard/preferences';
import { latestBackupRuns } from '@/lib/maintenance/backup';
import { latestRestoreRuns } from '@/lib/maintenance/restore';
import { latestMetrics } from '@/lib/metrics/service';
import { listSourceQualitySnapshots } from '@/lib/sources/quality';
import { listSourceSuggestions } from '@/lib/sources/suggestions';
import { APP_DESCRIPTION, APP_NAME, APP_VERSION } from '@/lib/constants';
import { groupPillarsByCategory, PILLARS } from '@/lib/pillars/catalog';
import { ContentViewTabs } from './content-view-tabs';
import { FeedItemCard } from './feed-item-card';
import { PillarFilterList } from './pillar-filter-list';
import { SettingsView } from './settings-view';
import { StatusView, type SourceStatusRow } from './status-view';

export const dynamic = 'force-dynamic';

const FEATURED_PILLARS = [
  'artificial-intelligence',
  'machine-learning',
  'software-engineering',
  'web-development',
  'cybersecurity',
  'startups',
  'science-general',
  'personal-finance',
] as const;

const FEED_VIEW = 'feed';
const SAVED_VIEW = 'saved';
const SETTINGS_VIEW = 'settings';
const STATUS_VIEW = 'status';
const EMPTY_PILLARS_PARAM = 'none';

type ContentView = typeof FEED_VIEW | typeof SAVED_VIEW | typeof SETTINGS_VIEW | typeof STATUS_VIEW;

type HomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function selectedPillarsFrom(
  raw: string | string[] | undefined,
  fallbackPillars: readonly string[],
): readonly string[] {
  if (typeof raw !== 'string') {
    return fallbackPillars;
  }

  if (raw === EMPTY_PILLARS_PARAM || raw.length === 0) {
    return [];
  }

  const selected = raw.split(',').filter((slug) => PILLARS.some((pillar) => pillar.slug === slug));
  return selected.length === 0 ? fallbackPillars : selected;
}

function selectedPillarLabel(selectedPillars: readonly string[]): string {
  return selectedPillars.length === 1
    ? 'Showing 1 pillar'
    : `Showing ${selectedPillars.length} pillars`;
}

function selectedViewFrom(raw: string | string[] | undefined): ContentView {
  if (raw === SAVED_VIEW || raw === SETTINGS_VIEW || raw === STATUS_VIEW) {
    return raw;
  }

  return FEED_VIEW;
}

function contentViewHref(view: ContentView, selectedPillars: readonly string[]): string {
  const params = new URLSearchParams();
  params.set(
    'pillars',
    selectedPillars.length === 0 ? EMPTY_PILLARS_PARAM : selectedPillars.join(','),
  );
  if (view === SAVED_VIEW) {
    params.set('view', SAVED_VIEW);
  }
  if (view === SETTINGS_VIEW) {
    params.set('view', SETTINGS_VIEW);
  }
  if (view === STATUS_VIEW) {
    params.set('view', STATUS_VIEW);
  }

  const query = params.toString();
  return query.length === 0 ? '/' : `/?${query}`;
}

function pillarSelectionHref(
  selectedPillars: readonly string[],
  selectedView: ContentView,
): string {
  return contentViewHref(selectedView, selectedPillars);
}

function statusMessage(params: Record<string, string | string[] | undefined>): string | null {
  const explicitMessage = typeof params.message === 'string' ? params.message : null;

  if (typeof params.ingest === 'string') {
    const aiStatus =
      typeof params.ai === 'string'
        ? ` AI curation ${params.ai}; scored ${String(params.scored ?? '0')} items.`
        : '';
    return `Ingestion ${params.ingest}. Found ${String(params.found ?? '0')} items.${aiStatus}`;
  }

  if (typeof params.ai === 'string') {
    return `AI curation ${params.ai}. Scored ${String(params.scored ?? '0')} items.`;
  }

  if (typeof params.summary === 'string') {
    return `AI summary ${params.summary}.`;
  }

  if (typeof params.feedback === 'string') {
    return `Feedback recorded: ${params.feedback}.`;
  }

  if (typeof params.source === 'string' && explicitMessage !== null) {
    return `Source ${params.source}: ${explicitMessage}`;
  }

  if (typeof params.prefs === 'string' && explicitMessage !== null) {
    return `Preferences ${params.prefs}: ${explicitMessage}`;
  }

  if (typeof params.maintenance === 'string' && explicitMessage !== null) {
    return `Maintenance ${params.maintenance}: ${explicitMessage}`;
  }

  return null;
}

function selectedPillarInputs(selectedPillars: readonly string[]) {
  return selectedPillars.map((pillarSlug) => (
    <input key={pillarSlug} type="hidden" name="pillarSlugs" value={pillarSlug} />
  ));
}

function viewTitle(view: ContentView): string {
  if (view === SAVED_VIEW) {
    return 'Saved For Later';
  }
  if (view === SETTINGS_VIEW) {
    return 'Settings';
  }
  if (view === STATUS_VIEW) {
    return 'Status';
  }

  return 'Curated Feed';
}

function formatMicroUsd(microUsd: number | null): string | null {
  if (microUsd === null || microUsd <= 0) {
    return null;
  }

  return `$${(microUsd / 1_000_000).toFixed(4)}`;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = (await searchParams) ?? {};
  const favoriteLists = listFavoriteLists();
  const appSettings = getAppSettings();
  const activeFavoritePillars =
    favoriteLists.find((favorite) => favorite.isActive)?.pillarSlugs ?? FEATURED_PILLARS;
  const selectedPillars = selectedPillarsFrom(params.pillars, activeFavoritePillars);
  const selectedPillarParam =
    selectedPillars.length === 0 ? EMPTY_PILLARS_PARAM : selectedPillars.join(',');
  const selectedView = selectedViewFrom(params.view);
  const allPillarSlugs = PILLARS.map((pillar) => pillar.slug);
  const groups = groupPillarsByCategory().map((group) => ({
    category: group.category,
    pillars: group.pillars.map((pillar) => ({ name: pillar.name, slug: pillar.slug })),
  }));
  const dashboard = getDashboardData(selectedPillars, {
    includeAiFeatures: appSettings.openAiApiKeyReady,
  });
  const visibleItemCount =
    selectedView === SAVED_VIEW ? dashboard.savedItems.length : dashboard.items.length;
  const sourceRows = getSourceCatalog();
  const muteRules = listMuteRules();
  const backupRuns = latestBackupRuns();
  const restoreRuns = latestRestoreRuns();
  const metrics = latestMetrics();
  const sourceQuality = listSourceQualitySnapshots();
  const sourceSuggestions = listSourceSuggestions();
  const sourceMap = new Map<string, SourceStatusRow>();

  for (const source of sourceRows) {
    const existing = sourceMap.get(source.id);
    if (existing === undefined) {
      sourceMap.set(source.id, {
        id: source.id,
        name: source.name,
        url: source.url,
        kind: source.kind,
        isEnabled: source.isEnabled,
        isUserManaged: source.isUserManaged,
        cooldownUntil: source.cooldownUntil,
        lastTestedAt: source.lastTestedAt,
        lastTestStatus: source.lastTestStatus,
        lastTestError: source.lastTestError,
        status: source.lastStatus ?? 'never',
        itemsSeen: source.itemsSeen ?? 0,
        lastFetchedAt: source.lastFetchedAt,
        consecutiveFailures: source.consecutiveFailures ?? 0,
        lastError: source.lastError,
        pillars: source.pillarSlug === null ? [] : [source.pillarSlug],
      });
      continue;
    }

    existing.lastError ??= source.lastError;
    if (source.pillarSlug !== null) {
      existing.pillars.push(source.pillarSlug);
    }
  }

  const message = statusMessage(params);

  return (
    <main className="page">
      <header className="page__header">
        <h1 className="page__title">{APP_NAME}</h1>
        <p className="page__tagline">{APP_DESCRIPTION}</p>
      </header>

      {message === null ? null : <p className="notice">{message}</p>}

      <section className="dashboard-grid" aria-label="Dashboard">
        <aside className="panel panel--filters">
          <h2>Pillars</h2>
          <div className="pill-summary">
            <span>{selectedPillarLabel(selectedPillars)}</span>
            <div className="pill-actions" aria-label="Pillar selection actions">
              <a
                className="text-button text-button--link"
                href={pillarSelectionHref(allPillarSlugs, selectedView)}
              >
                Select all
              </a>
              <a
                className="text-button text-button--link"
                href={pillarSelectionHref([], selectedView)}
              >
                Deselect all
              </a>
            </div>
          </div>
          <PillarFilterList
            activeView={selectedView}
            groups={groups}
            selectedPillars={selectedPillars}
          />
          <form
            className="stacked-form compact-form"
            action="/api/preferences/favorites"
            method="post"
          >
            <h3>Favorite List</h3>
            <input type="hidden" name="intent" value="save" />
            <input type="hidden" name="returnPillars" value={selectedPillarParam} />
            {selectedPillarInputs(selectedPillars)}
            <label>
              Name
              <input name="name" placeholder="Morning scan" />
            </label>
            <button className="text-button" type="submit">
              Save current pillars
            </button>
          </form>
          {favoriteLists.length === 0 ? null : (
            <div className="mini-list" aria-label="Favorite lists">
              {favoriteLists.map((favorite) => (
                <div key={favorite.id} className="mini-list__row">
                  <span>
                    {favorite.name}
                    {favorite.isActive ? ' (active)' : ''}
                  </span>
                  <form action="/api/preferences/favorites" method="post">
                    <input type="hidden" name="intent" value="activate" />
                    <input type="hidden" name="listId" value={favorite.id} />
                    <button className="text-button" type="submit">
                      Use
                    </button>
                  </form>
                  <form action="/api/preferences/favorites" method="post">
                    <input type="hidden" name="intent" value="delete" />
                    <input type="hidden" name="listId" value={favorite.id} />
                    <button className="text-button" type="submit">
                      Delete
                    </button>
                  </form>
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className="feed" aria-label={viewTitle(selectedView)}>
          <ContentViewTabs
            activeView={selectedView}
            feedHref={contentViewHref(FEED_VIEW, selectedPillars)}
            savedCount={dashboard.savedItems.length}
            savedHref={contentViewHref(SAVED_VIEW, selectedPillars)}
            settingsHref={contentViewHref(SETTINGS_VIEW, selectedPillars)}
            statusHref={contentViewHref(STATUS_VIEW, selectedPillars)}
          />
          <div className="feed-header">
            <h2>{viewTitle(selectedView)}</h2>
            {selectedView === FEED_VIEW ? (
              <form className="feed-header__action" action="/api/ingest" method="post">
                <input type="hidden" name="pillars" value={selectedPillarParam} />
                <button className="button" type="submit">
                  Refresh feeds
                </button>
              </form>
            ) : null}
          </div>
          {selectedView === FEED_VIEW ? (
            <>
              {dashboard.latestRun === null ? (
                <p className="empty">
                  No ingestion run yet. Refresh feeds to pull real public results.
                </p>
              ) : (
                <p className="muted">
                  Latest run: {dashboard.latestRun.status}, {dashboard.latestRun.itemsFound} found,{' '}
                  {dashboard.latestRun.itemsInserted} new.
                </p>
              )}
              {dashboard.latestAiRun === null ? null : (
                <p className="muted">
                  Latest AI: {dashboard.latestAiRun.status}, {dashboard.latestAiRun.itemsScored}{' '}
                  scored on {dashboard.latestAiRun.model}
                  {dashboard.latestAiRun.totalTokens === null
                    ? ''
                    : `, ${dashboard.latestAiRun.totalTokens} tokens`}
                  {formatMicroUsd(dashboard.latestAiRun.estimatedCostMicroUsd) === null
                    ? ''
                    : `, about ${formatMicroUsd(dashboard.latestAiRun.estimatedCostMicroUsd)}`}
                  {dashboard.latestAiRun.errorMessage === null
                    ? '.'
                    : `. ${dashboard.latestAiRun.errorMessage}`}
                </p>
              )}

              <div className="item-list">
                {dashboard.items.map((item) => (
                  <FeedItemCard
                    canSummarize={appSettings.openAiApiKeyReady}
                    key={item.id}
                    item={item}
                    mode={FEED_VIEW}
                    selectedPillarParam={selectedPillarParam}
                  />
                ))}
              </div>
            </>
          ) : selectedView === SAVED_VIEW ? (
            dashboard.savedItems.length === 0 ? (
              <p className="empty">
                No saved articles yet. Save from the curated feed to read later.
              </p>
            ) : (
              <div className="item-list">
                {dashboard.savedItems.map((item) => (
                  <FeedItemCard
                    canSummarize={appSettings.openAiApiKeyReady}
                    key={`${item.id}-${item.savedAt}`}
                    item={item}
                    mode={SAVED_VIEW}
                    selectedPillarParam={selectedPillarParam}
                  />
                ))}
              </div>
            )
          ) : selectedView === SETTINGS_VIEW ? (
            <SettingsView
              appSettings={appSettings}
              muteRules={muteRules}
              selectedPillarParam={selectedPillarParam}
              selectedPillars={selectedPillars}
              sourceSuggestions={sourceSuggestions}
            />
          ) : (
            <StatusView
              backupRuns={backupRuns}
              metrics={metrics}
              restoreRuns={restoreRuns}
              selectedPillarParam={selectedPillarParam}
              sourceQuality={sourceQuality}
              sources={Array.from(sourceMap.values())}
            />
          )}
        </section>
      </section>

      <footer className="status-bar" aria-label="Status bar">
        <div className="status-bar__inner">
          <span className="badge">v{APP_VERSION}</span>
          <span className="badge">{dashboard.sourceCount} sources</span>
          <span className="badge">{dashboard.healthySourceCount} healthy</span>
          <span className="badge">{visibleItemCount} shown</span>
          <a className="badge badge--link" href="/api/health">
            health
          </a>
        </div>
      </footer>
    </main>
  );
}
