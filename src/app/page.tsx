import {
  FEED_PAGE_SIZE_OPTIONS,
  getDashboardData,
  getSourceCatalog,
  normalizeFeedPage,
  normalizeFeedPageSize,
  normalizeSearchKeywords,
  type FeedFilters,
  type FeedPagination,
  type DashboardData,
} from '@/lib/dashboard/data';
import {
  getAppSettings,
  listFavoriteLists,
  listMuteRules,
  type AppSettingsSummary,
} from '@/lib/dashboard/preferences';
import { latestBackupRuns } from '@/lib/maintenance/backup';
import { latestRestoreRuns } from '@/lib/maintenance/restore';
import { latestMetrics } from '@/lib/metrics/service';
import { listSourceQualitySnapshots } from '@/lib/sources/quality';
import { latestSourceScanRuns } from '@/lib/sources/ai-scan';
import { listSourceSuggestions } from '@/lib/sources/suggestions';
import { APP_DESCRIPTION, APP_NAME } from '@/lib/constants';
import { groupPillarsByCategory, PILLARS } from '@/lib/pillars/catalog';
import { ContentViewTabs } from './content-view-tabs';
import { FeedFilterControls } from './feed-filter-controls';
import { FeedItemCard } from './feed-item-card';
import { PillarFilterList } from './pillar-filter-list';
import { SettingsView } from './settings-view';
import { StickySidebar } from './sticky-sidebar';
import { StatusView, type SourceStatusRow } from './status-view';
import { ToastScrollRestoration } from './toast-scroll-restoration';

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

type StatusNotification = {
  message: string;
  tone: 'success' | 'warning';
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
    ? 'Showing 1 area of interest'
    : `Showing ${selectedPillars.length} areas of interest`;
}

function selectedViewFrom(raw: string | string[] | undefined): ContentView {
  if (raw === SAVED_VIEW || raw === SETTINGS_VIEW || raw === STATUS_VIEW) {
    return raw;
  }

  return FEED_VIEW;
}

function contentViewHref(
  view: ContentView,
  selectedPillars: readonly string[],
  feedFilters?: FeedFilters,
): string {
  const params = new URLSearchParams();
  params.set(
    'pillars',
    selectedPillars.length === 0 ? EMPTY_PILLARS_PARAM : selectedPillars.join(','),
  );
  if ((view === FEED_VIEW || view === SAVED_VIEW) && feedFilters !== undefined) {
    params.set('limit', String(feedFilters.pageSize));
    if (feedFilters.page > 1) {
      params.set('page', String(feedFilters.page));
    }
    if (feedFilters.searchKeywords.length > 0) {
      params.set('keywords', feedFilters.searchKeywords.join(','));
    }
  }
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
  feedFilters?: FeedFilters,
): string {
  return contentViewHref(selectedView, selectedPillars, feedFilters);
}

function statusTone(rawStatus: string | string[] | undefined): StatusNotification['tone'] {
  return rawStatus === 'failed' ? 'warning' : 'success';
}

function statusNotification(
  params: Record<string, string | string[] | undefined>,
): StatusNotification | null {
  const explicitMessage = typeof params.message === 'string' ? params.message : null;

  if (typeof params.ingest === 'string') {
    const aiStatus =
      typeof params.ai === 'string'
        ? ` AI curation ${params.ai}; scored ${String(params.scored ?? '0')} items.`
        : '';
    return {
      message: `Ingestion ${params.ingest}. Found ${String(params.found ?? '0')} items.${aiStatus}`,
      tone: statusTone(params.ingest),
    };
  }

  if (typeof params.ai === 'string') {
    return {
      message: `AI curation ${params.ai}. Scored ${String(params.scored ?? '0')} items.`,
      tone: statusTone(params.ai),
    };
  }

  if (typeof params.summary === 'string') {
    return {
      message: `AI summary ${params.summary}.`,
      tone: statusTone(params.summary),
    };
  }

  if (typeof params.feedback === 'string') {
    return {
      message: `Feedback recorded: ${params.feedback}.`,
      tone: 'success',
    };
  }

  if (typeof params.source === 'string' && explicitMessage !== null) {
    return {
      message: `Source ${params.source}: ${explicitMessage}`,
      tone: statusTone(params.source),
    };
  }

  if (typeof params.prefs === 'string' && explicitMessage !== null) {
    return {
      message: `Preferences ${params.prefs}: ${explicitMessage}`,
      tone: statusTone(params.prefs),
    };
  }

  if (typeof params.maintenance === 'string' && explicitMessage !== null) {
    return {
      message: `Maintenance ${params.maintenance}: ${explicitMessage}`,
      tone: statusTone(params.maintenance),
    };
  }

  return null;
}

function feedFiltersFromParams(params: Record<string, string | string[] | undefined>): FeedFilters {
  return {
    page: normalizeFeedPage(params.page),
    pageSize: normalizeFeedPageSize(params.limit),
    searchKeywords: normalizeSearchKeywords(params.keywords, params.keyword, params.q),
  };
}

function feedHrefWithFilters(
  view: typeof FEED_VIEW | typeof SAVED_VIEW,
  selectedPillars: readonly string[],
  currentFilters: FeedFilters,
  overrides: Partial<FeedFilters>,
): string {
  return contentViewHref(view, selectedPillars, {
    page: overrides.page ?? currentFilters.page,
    pageSize: overrides.pageSize ?? currentFilters.pageSize,
    searchKeywords: overrides.searchKeywords ?? currentFilters.searchKeywords,
  });
}

function paginationPageLabel(pagination: FeedPagination): string {
  return `results ${pagination.startItem}-${pagination.endItem} of ${pagination.totalItems}`;
}

function FeedPaginationControls({
  filters,
  pagination,
  selectedPillars,
  view,
}: {
  filters: FeedFilters;
  pagination: FeedPagination;
  selectedPillars: readonly string[];
  view: typeof FEED_VIEW | typeof SAVED_VIEW;
}) {
  const label = view === SAVED_VIEW ? 'Saved pagination' : 'Feed pagination';

  return (
    <nav className="feed-footer-pagination" aria-label={label}>
      {pagination.hasPreviousPage ? (
        <a
          className="text-button text-button--link"
          href={feedHrefWithFilters(view, selectedPillars, filters, {
            page: pagination.page - 1,
          })}
        >
          Previous
        </a>
      ) : (
        <span aria-disabled="true" className="text-button text-button--disabled">
          Previous
        </span>
      )}
      <span className="pagination-summary">{paginationPageLabel(pagination)}</span>
      {pagination.hasNextPage ? (
        <a
          className="text-button text-button--link"
          href={feedHrefWithFilters(view, selectedPillars, filters, {
            page: pagination.page + 1,
          })}
        >
          Next
        </a>
      ) : (
        <span aria-disabled="true" className="text-button text-button--disabled">
          Next
        </span>
      )}
    </nav>
  );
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

function statusMetricClass(isHealthy: boolean): string {
  return isHealthy ? 'status-metric status-metric--good' : 'status-metric status-metric--warning';
}

function aiStatusMetricClass(run: DashboardData['latestAiRun']): string {
  if (run === null || run.status === 'skipped') {
    return 'status-metric status-metric--wide';
  }

  return `${statusMetricClass(run.status === 'success')} status-metric--wide`;
}

function openAiApiStatusText(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'not configured';
  }

  if (appSettings.openAiApiKeyReady) {
    return 'ready';
  }

  return appSettings.openAiApiKeyTestStatus === 'failed' ? 'test failed' : 'needs test';
}

function openAiApiStatusDetail(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'add key in settings';
  }

  if (appSettings.openAiApiKeyReady) {
    return 'connected';
  }

  if (appSettings.openAiApiKeyTestStatus === 'failed') {
    return 'check settings';
  }

  return 'run connection test';
}

function openAiApiStatusClass(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'status-metric status-metric--link';
  }

  return `${statusMetricClass(appSettings.openAiApiKeyReady)} status-metric--link`;
}

function latestRunDetail(run: DashboardData['latestRun']): string {
  return run === null ? 'no run yet' : `${run.itemsFound} found, ${run.itemsInserted} new`;
}

function latestAiDetail(run: DashboardData['latestAiRun']): string {
  if (run === null) {
    return 'no AI run yet';
  }

  const cost = formatMicroUsd(run.estimatedCostMicroUsd);
  const tokenText = run.totalTokens === null ? '' : `, ${run.totalTokens} tokens`;
  const costText = cost === null ? '' : `, about ${cost}`;
  const errorText =
    run.errorMessage === null || run.status !== 'failed' ? '' : `, ${run.errorMessage}`;
  return `${run.itemsScored} scored on ${run.model}${tokenText}${costText}${errorText}`;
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
  const requestedFeedFilters = feedFiltersFromParams(params);
  const allPillarSlugs = PILLARS.map((pillar) => pillar.slug);
  const groups = groupPillarsByCategory().map((group) => ({
    category: group.category,
    pillars: group.pillars.map((pillar) => ({ name: pillar.name, slug: pillar.slug })),
  }));
  const dashboard = getDashboardData(selectedPillars, {
    includeAiFeatures: appSettings.openAiApiKeyReady,
    feedFilters: requestedFeedFilters,
  });
  const activeFeedFilters = {
    ...dashboard.feedFilters,
    page:
      selectedView === SAVED_VIEW ? dashboard.savedPagination.page : dashboard.feedPagination.page,
  };
  const sourceRows = getSourceCatalog();
  const muteRules = listMuteRules();
  const backupRuns = latestBackupRuns();
  const restoreRuns = latestRestoreRuns();
  const metrics = latestMetrics();
  const sourceQuality = listSourceQualitySnapshots();
  const sourceScanRuns = latestSourceScanRuns();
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

  const notification = statusNotification(params);
  const feedEmptyMessage =
    dashboard.latestRun === null && dashboard.feedFilters.searchKeywords.length === 0
      ? 'No ingestion run yet. Refresh feeds to pull real public results.'
      : 'No feed results match the current filters.';
  const savedEmptyMessage =
    dashboard.savedTotalItems === 0
      ? 'No saved articles yet. Save from the curated feed to read later.'
      : 'No saved articles match the current filters.';

  return (
    <main className="page">
      <ToastScrollRestoration />
      <header className="page__header">
        <h1 className="page__title">{APP_NAME}</h1>
        <p className="page__tagline">{APP_DESCRIPTION}</p>
      </header>

      {notification === null ? null : (
        <div className="toast-region" aria-atomic="true" aria-live="polite">
          <p className={`toast toast--${notification.tone}`} role="status">
            {notification.message}
          </p>
        </div>
      )}

      <section className="dashboard-grid" aria-label="Dashboard">
        <StickySidebar>
          <h2>Areas of Interest</h2>
          <div className="pill-summary">
            <span>{selectedPillarLabel(selectedPillars)}</span>
            <div className="pill-actions" aria-label="Area of interest selection actions">
              <a
                className="text-button text-button--link"
                href={pillarSelectionHref(allPillarSlugs, selectedView, activeFeedFilters)}
              >
                Select all
              </a>
              <a
                className="text-button text-button--link"
                href={pillarSelectionHref([], selectedView, activeFeedFilters)}
              >
                Clear all
              </a>
            </div>
          </div>
          <PillarFilterList
            activeView={selectedView}
            feedKeywords={activeFeedFilters.searchKeywords}
            feedLimit={activeFeedFilters.pageSize}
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
              Save current areas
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
        </StickySidebar>

        <section className="feed" aria-label={viewTitle(selectedView)}>
          <div className="feed-sticky">
            <ContentViewTabs
              activeView={selectedView}
              feedHref={contentViewHref(FEED_VIEW, selectedPillars, activeFeedFilters)}
              savedCount={dashboard.savedTotalItems}
              savedHref={contentViewHref(SAVED_VIEW, selectedPillars, {
                ...activeFeedFilters,
                page: 1,
              })}
              settingsHref={contentViewHref(SETTINGS_VIEW, selectedPillars)}
              statusHref={contentViewHref(STATUS_VIEW, selectedPillars)}
            />
            <div className="feed-header">
              <h2>{viewTitle(selectedView)}</h2>
              {selectedView === FEED_VIEW ? (
                <div className="feed-header__actions">
                  <form className="feed-header__action" action="/api/ingest" method="post">
                    <input type="hidden" name="pillars" value={selectedPillarParam} />
                    <button className="button" type="submit">
                      Refresh feeds
                    </button>
                  </form>
                </div>
              ) : null}
            </div>
            {selectedView === FEED_VIEW ? (
              <FeedFilterControls
                filters={activeFeedFilters}
                pageSizeOptions={FEED_PAGE_SIZE_OPTIONS}
                selectedPillars={selectedPillars}
                totalItems={dashboard.feedPagination.totalItems}
                view={FEED_VIEW}
              />
            ) : selectedView === SAVED_VIEW ? (
              <FeedFilterControls
                filters={activeFeedFilters}
                pageSizeOptions={FEED_PAGE_SIZE_OPTIONS}
                selectedPillars={selectedPillars}
                totalItems={dashboard.savedPagination.totalItems}
                view={SAVED_VIEW}
              />
            ) : null}
          </div>
          {selectedView === FEED_VIEW ? (
            <>
              {dashboard.items.length === 0 ? (
                <p className="empty">{feedEmptyMessage}</p>
              ) : (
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
              )}
              <FeedPaginationControls
                filters={activeFeedFilters}
                pagination={dashboard.feedPagination}
                selectedPillars={selectedPillars}
                view={FEED_VIEW}
              />
            </>
          ) : selectedView === SAVED_VIEW ? (
            <>
              {dashboard.savedItems.length === 0 ? (
                <p className="empty">{savedEmptyMessage}</p>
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
              )}
              <FeedPaginationControls
                filters={activeFeedFilters}
                pagination={dashboard.savedPagination}
                selectedPillars={selectedPillars}
                view={SAVED_VIEW}
              />
            </>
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
              sourceScanRuns={sourceScanRuns}
              sourceQuality={sourceQuality}
              sources={Array.from(sourceMap.values())}
            />
          )}
        </section>
      </section>

      <footer className="status-bar" aria-label="Status bar">
        <div className="status-bar__inner">
          <span
            className={`${statusMetricClass(dashboard.latestRun?.status === 'success')} status-metric--wide`}
          >
            <span>latest run</span>
            <strong>{dashboard.latestRun?.status ?? 'none'}</strong>
            <small>{latestRunDetail(dashboard.latestRun)}</small>
          </span>
          <span className={aiStatusMetricClass(dashboard.latestAiRun)}>
            <span>latest AI</span>
            <strong>{dashboard.latestAiRun?.status ?? 'none'}</strong>
            <small>{latestAiDetail(dashboard.latestAiRun)}</small>
          </span>
          <span className="status-metric">
            <span>sources</span>
            <strong>{dashboard.sourceCount}</strong>
          </span>
          <span className={statusMetricClass(dashboard.healthySourceCount > 0)}>
            <span>healthy</span>
            <strong>{dashboard.healthySourceCount}</strong>
          </span>
          <span className="status-metric">
            <span>{selectedView === SAVED_VIEW ? 'saved' : 'results'}</span>
            <strong>
              {selectedView === SAVED_VIEW
                ? dashboard.savedPagination.totalItems
                : dashboard.feedPagination.totalItems}
            </strong>
          </span>
          <a
            className={openAiApiStatusClass(appSettings)}
            href={contentViewHref(SETTINGS_VIEW, selectedPillars)}
          >
            <span>OpenAI API</span>
            <strong>{openAiApiStatusText(appSettings)}</strong>
            <small>{openAiApiStatusDetail(appSettings)}</small>
          </a>
        </div>
      </footer>
    </main>
  );
}
