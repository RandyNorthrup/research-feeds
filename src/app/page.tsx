import { getDashboardData, getSourceCatalog } from '@/lib/dashboard/data';
import { listFavoriteLists, listMuteRules } from '@/lib/dashboard/preferences';
import { latestAiEvalRuns } from '@/lib/ai/evals';
import { briefHistory, latestContentExports, latestPromptComparisons } from '@/lib/ai/prompt-tools';
import { latestSimilarities } from '@/lib/ai/similarity';
import { latestBackupRuns } from '@/lib/maintenance/backup';
import { latestRestoreRuns } from '@/lib/maintenance/restore';
import { latestMetrics } from '@/lib/metrics/service';
import { listSourceQualitySnapshots } from '@/lib/sources/quality';
import { listSourceSuggestions } from '@/lib/sources/suggestions';
import { APP_DESCRIPTION, APP_NAME, APP_VERSION } from '@/lib/constants';
import { getEnv } from '@/lib/config/env';
import { groupPillarsByCategory, PILLARS } from '@/lib/pillars/catalog';
import Link from 'next/link';
import { ContentViewTabs } from './content-view-tabs';
import { FeedItemCard } from './feed-item-card';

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

type ContentView = typeof FEED_VIEW | typeof SAVED_VIEW;

type HomePageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

function selectedPillarsFrom(
  raw: string | string[] | undefined,
  fallbackPillars: readonly string[],
): readonly string[] {
  if (typeof raw !== 'string' || raw.length === 0) {
    return fallbackPillars;
  }

  const selected = raw.split(',').filter((slug) => PILLARS.some((pillar) => pillar.slug === slug));
  return selected.length === 0 ? fallbackPillars : selected;
}

function pillarHref(selectedPillars: readonly string[], slug: string): string {
  const selected = new Set(selectedPillars);
  if (selected.has(slug)) {
    selected.delete(slug);
  } else {
    selected.add(slug);
  }

  const nextPillars = Array.from(selected);
  return nextPillars.length === 0 ? '/' : `/?pillars=${nextPillars.join(',')}`;
}

function singlePillarHref(slug: string): string {
  return `/?pillars=${slug}`;
}

function selectedPillarLabel(selectedPillars: readonly string[]): string {
  return selectedPillars.length === 1
    ? 'Showing 1 pillar'
    : `Showing ${selectedPillars.length} pillars`;
}

function selectedViewFrom(raw: string | string[] | undefined): ContentView {
  return raw === SAVED_VIEW ? SAVED_VIEW : FEED_VIEW;
}

function contentViewHref(view: ContentView, selectedPillars: readonly string[]): string {
  const params = new URLSearchParams();
  if (selectedPillars.length > 0) {
    params.set('pillars', selectedPillars.join(','));
  }
  if (view === SAVED_VIEW) {
    params.set('view', SAVED_VIEW);
  }

  const query = params.toString();
  return query.length === 0 ? '/' : `/?${query}`;
}

function statusMessage(
  params: Record<string, string | string[] | undefined>,
  showAiFeatures: boolean,
): string | null {
  const explicitMessage = typeof params.message === 'string' ? params.message : null;

  if (typeof params.ingest === 'string') {
    return `Ingestion ${params.ingest}. Found ${String(params.found ?? '0')} items.`;
  }

  if (showAiFeatures && typeof params.ai === 'string') {
    return `AI curation ${params.ai}. Scored ${String(params.scored ?? '0')} items.`;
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

  if (showAiFeatures && typeof params.evals === 'string' && explicitMessage !== null) {
    return `AI evals ${params.evals}: ${explicitMessage}`;
  }

  return null;
}

function selectedPillarInputs(selectedPillars: readonly string[]) {
  return selectedPillars.map((pillarSlug) => (
    <input key={pillarSlug} type="hidden" name="pillarSlugs" value={pillarSlug} />
  ));
}

function feedbackReturnInputs(selectedPillars: readonly string[], returnView: ContentView) {
  return (
    <>
      <input type="hidden" name="returnPillars" value={selectedPillars.join(',')} />
      <input type="hidden" name="returnView" value={returnView} />
    </>
  );
}

function formatMicroUsd(microUsd: number | null): string | null {
  if (microUsd === null || microUsd <= 0) {
    return null;
  }

  return `$${(microUsd / 1_000_000).toFixed(4)}`;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = (await searchParams) ?? {};
  const showAiFeatures = getEnv().AI_UI_ENABLED;
  const favoriteLists = listFavoriteLists();
  const activeFavoritePillars =
    favoriteLists.find((favorite) => favorite.isActive)?.pillarSlugs ?? FEATURED_PILLARS;
  const selectedPillars = selectedPillarsFrom(params.pillars, activeFavoritePillars);
  const selectedPillarParam = selectedPillars.join(',');
  const selectedView = selectedViewFrom(params.view);
  const groups = groupPillarsByCategory();
  const dashboard = getDashboardData(selectedPillars, { includeAiFeatures: showAiFeatures });
  const visibleItemCount =
    selectedView === SAVED_VIEW ? dashboard.savedItems.length : dashboard.items.length;
  const sourceRows = getSourceCatalog();
  const muteRules = listMuteRules();
  const backupRuns = latestBackupRuns();
  const restoreRuns = latestRestoreRuns();
  const evalRuns = showAiFeatures ? latestAiEvalRuns() : [];
  const metrics = latestMetrics();
  const sourceQuality = listSourceQualitySnapshots();
  const sourceSuggestions = listSourceSuggestions();
  const promptComparisons = showAiFeatures ? latestPromptComparisons() : [];
  const dailyBriefHistory = showAiFeatures ? briefHistory() : [];
  const contentExports = showAiFeatures ? latestContentExports() : [];
  const similarities = showAiFeatures ? latestSimilarities() : [];
  const sourceMap = new Map<
    string,
    {
      id: string;
      name: string;
      url: string;
      kind: string;
      isEnabled: boolean;
      isUserManaged: boolean;
      cooldownUntil: string | null;
      lastTestedAt: string | null;
      lastTestStatus: string;
      lastTestError: string | null;
      status: string;
      itemsSeen: number;
      lastFetchedAt: string | null;
      consecutiveFailures: number;
      lastError: string | null;
      pillars: string[];
    }
  >();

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

  const message = statusMessage(params, showAiFeatures);

  return (
    <main className="page">
      <header className="page__header">
        <h1 className="page__title">{APP_NAME}</h1>
        <p className="page__tagline">{APP_DESCRIPTION}</p>
        <p className="page__meta">
          <span className="badge">v{APP_VERSION}</span>
          <span className="badge">{dashboard.sourceCount} sources</span>
          <span className="badge">{dashboard.healthySourceCount} healthy</span>
          <span className="badge">{visibleItemCount} shown</span>
          <a className="badge badge--link" href="/api/health">
            health
          </a>
        </p>
      </header>

      {message === null ? null : <p className="notice">{message}</p>}

      <section className="toolbar" aria-label="Feed actions">
        <form action="/api/ingest" method="post">
          <input type="hidden" name="pillars" value={selectedPillarParam} />
          <button className="button" type="submit">
            Refresh feeds
          </button>
        </form>
        {showAiFeatures ? (
          <form action="/api/ai/curate" method="post">
            <input type="hidden" name="force" value="true" />
            <button className="button button--secondary" type="submit">
              Curate with AI
            </button>
          </form>
        ) : null}
        <form action="/api/maintenance/backup" method="post">
          <button className="button button--secondary" type="submit">
            Backup now
          </button>
        </form>
        {showAiFeatures ? (
          <>
            <form action="/api/ai/evals" method="post">
              <button className="button button--secondary" type="submit">
                Run AI evals
              </button>
            </form>
            <form action="/api/ai/similarity" method="post">
              <button className="button button--secondary" type="submit">
                Find similar items
              </button>
            </form>
            <form action="/api/ai/export" method="post">
              <button className="button button--secondary" type="submit">
                Export draft bundle
              </button>
            </form>
          </>
        ) : null}
      </section>

      <section className="dashboard-grid" aria-label="Dashboard">
        <aside className="panel panel--filters">
          <h2>Pillars</h2>
          <div className="pill-summary">
            <span>{selectedPillarLabel(selectedPillars)}</span>
            <Link className="text-button text-button--link" href="/">
              Featured set
            </Link>
          </div>
          <div className="pillar-links">
            {groups.map((group) => (
              <div key={group.category}>
                <h3>{group.category}</h3>
                {group.pillars.map((pillar) => {
                  const isSelected = selectedPillars.includes(pillar.slug);
                  return (
                    <div key={pillar.slug} className="pill-row">
                      <a
                        aria-current={isSelected ? 'true' : undefined}
                        className={isSelected ? 'pill-link pill-link--selected' : 'pill-link'}
                        href={singlePillarHref(pillar.slug)}
                      >
                        {pillar.name}
                      </a>
                      <a
                        aria-label={isSelected ? `Remove ${pillar.name}` : `Add ${pillar.name}`}
                        className="pill-toggle"
                        href={pillarHref(selectedPillars, pillar.slug)}
                      >
                        {isSelected ? 'x' : '+'}
                      </a>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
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

        <section
          className="feed"
          aria-label={selectedView === SAVED_VIEW ? 'Saved for later' : 'Curated items'}
        >
          <ContentViewTabs
            activeView={selectedView}
            feedHref={contentViewHref(FEED_VIEW, selectedPillars)}
            savedCount={dashboard.savedItems.length}
            savedHref={contentViewHref(SAVED_VIEW, selectedPillars)}
          />
          <h2>{selectedView === SAVED_VIEW ? 'Saved For Later' : 'Curated Feed'}</h2>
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

              {dashboard.dailyBrief === null ? null : (
                <section className="insight-panel" aria-label="Daily brief">
                  <div className="insight-panel__header">
                    <p className="eyebrow">{dashboard.dailyBrief.generatedForDate}</p>
                    <h3>{dashboard.dailyBrief.title}</h3>
                  </div>
                  <p>{dashboard.dailyBrief.summary}</p>
                  <ul className="compact-list">
                    {dashboard.dailyBrief.highlights.map((highlight) => (
                      <li key={highlight}>{highlight}</li>
                    ))}
                  </ul>
                  {dashboard.dailyBrief.nextActions.length === 0 ? null : (
                    <div className="idea-box">
                      <strong>Next actions</strong>
                      <ul className="compact-list">
                        {dashboard.dailyBrief.nextActions.map((action) => (
                          <li key={action}>{action}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {dashboard.clusters.length === 0 ? null : (
                <section className="cluster-section" aria-label="AI story clusters">
                  <h3>Story Clusters</h3>
                  <div className="cluster-grid">
                    {dashboard.clusters.map((cluster) => (
                      <article key={cluster.title} className="cluster-card">
                        <h4>{cluster.title}</h4>
                        <p>{cluster.summary}</p>
                        <p className="why">Why it matters: {cluster.whyMatters}</p>
                        <p className="item-card__tags">
                          {cluster.pillarSlugs.slice(0, 4).map((slug) => (
                            <span key={slug} className="keyword">
                              {slug}
                            </span>
                          ))}
                          <span className="keyword">{cluster.itemIds.length} items</span>
                        </p>
                        {cluster.contentIdeas.length === 0 ? null : (
                          <ul className="compact-list">
                            {cluster.contentIdeas.map((idea) => (
                              <li key={idea}>{idea}</li>
                            ))}
                          </ul>
                        )}
                      </article>
                    ))}
                  </div>
                </section>
              )}

              <div className="item-list">
                {dashboard.items.map((item) => (
                  <FeedItemCard
                    key={item.id}
                    item={item}
                    selectedPillarParam={selectedPillarParam}
                  />
                ))}
              </div>
            </>
          ) : dashboard.savedItems.length === 0 ? (
            <p className="empty">
              No saved articles yet. Save from the curated feed to read later.
            </p>
          ) : (
            <div className="item-list">
              {dashboard.savedItems.map((item) => (
                <article key={`${item.id}-${item.savedAt}`} className="item-card">
                  <div className="item-card__header">
                    <p className="item-card__source">{item.sourceName}</p>
                    <p className="item-card__score">saved {item.savedAt}</p>
                  </div>
                  <h3>
                    <a href={item.url} rel="noreferrer" target="_blank">
                      {item.title}
                    </a>
                  </h3>
                  <p>{item.excerpt}</p>
                  {item.pillarSlugs.length === 0 ? null : (
                    <p className="item-card__tags">
                      {item.pillarSlugs.slice(0, 4).map((slug) => (
                        <span key={slug} className="keyword">
                          {slug}
                        </span>
                      ))}
                    </p>
                  )}
                  <div className="feedback-row">
                    <form action="/api/feedback" method="post">
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="action" value="unsave" />
                      {feedbackReturnInputs(selectedPillars, SAVED_VIEW)}
                      <button className="text-button" type="submit">
                        Unsave
                      </button>
                    </form>
                    <form action="/api/feedback" method="post">
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="action" value="hide" />
                      {feedbackReturnInputs(selectedPillars, SAVED_VIEW)}
                      <button className="text-button" type="submit">
                        Hide
                      </button>
                    </form>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>

      <section className="management-grid" aria-label="Source and preference management">
        <section className="panel">
          <h2>Add Source</h2>
          <form className="stacked-form" action="/api/sources" method="post">
            <input type="hidden" name="intent" value="create" />
            <input type="hidden" name="returnPillars" value={selectedPillarParam} />
            {selectedPillarInputs(selectedPillars)}
            <label>
              Name
              <input name="name" placeholder="Source name" />
            </label>
            <label>
              Feed URL
              <input name="url" placeholder="https://example.com/feed.xml" required />
            </label>
            <label>
              Homepage URL
              <input name="homepageUrl" placeholder="https://example.com" />
            </label>
            <label>
              Description
              <input name="description" placeholder="What this source covers" />
            </label>
            <button className="button" type="submit">
              Save source
            </button>
          </form>
          <form className="stacked-form" action="/api/sources/opml" method="post">
            {selectedPillarInputs(selectedPillars)}
            <label>
              OPML
              <textarea name="opml" rows={5} placeholder='<opml version="2.0">...' />
            </label>
            <button className="button button--secondary" type="submit">
              Import OPML
            </button>
          </form>
          <a className="badge badge--link" href="/api/sources/opml">
            Export OPML
          </a>
          <form
            className="stacked-form"
            action="/api/sources/discover"
            method="get"
            target="_blank"
          >
            <label>
              Website URL
              <input name="url" placeholder="https://example.com" />
            </label>
            <button className="text-button" type="submit">
              Find feeds
            </button>
          </form>
          <form className="stacked-form" action="/api/sources/suggest" method="post">
            {selectedPillarInputs(selectedPillars)}
            <label>
              Suggest feeds from website
              <input name="websiteUrl" placeholder="https://example.com" />
            </label>
            <button className="button button--secondary" type="submit">
              Create suggestions
            </button>
          </form>
          {sourceSuggestions.length === 0 ? null : (
            <div className="mini-list" aria-label="Source suggestions">
              {sourceSuggestions.map((suggestion) => (
                <div key={suggestion.id} className="mini-list__row mini-list__row--block">
                  <strong>{suggestion.title}</strong>
                  <a href={suggestion.sourceUrl} rel="noreferrer" target="_blank">
                    {suggestion.sourceUrl}
                  </a>
                  <span>
                    {suggestion.status}, score {suggestion.score}, {suggestion.reason}
                  </span>
                  <p className="item-card__tags">
                    {suggestion.pillarSlugs.map((pillarSlug) => (
                      <span key={pillarSlug} className="keyword">
                        {pillarSlug}
                      </span>
                    ))}
                  </p>
                  <div className="feedback-row">
                    <form action="/api/sources/suggestions" method="post">
                      <input type="hidden" name="intent" value="approve" />
                      <input type="hidden" name="suggestionId" value={suggestion.id} />
                      <button className="text-button" type="submit">
                        Approve
                      </button>
                    </form>
                    <form action="/api/sources/suggestions" method="post">
                      <input type="hidden" name="intent" value="reject" />
                      <input type="hidden" name="suggestionId" value={suggestion.id} />
                      <button className="text-button" type="submit">
                        Reject
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel">
          <h2>Mute Rules</h2>
          <form className="inline-form" action="/api/preferences/mutes" method="post">
            <input type="hidden" name="intent" value="add" />
            <input type="hidden" name="returnPillars" value={selectedPillarParam} />
            <input name="term" placeholder="term to mute" />
            <button className="button button--secondary" type="submit">
              Add
            </button>
          </form>
          <div className="mini-list">
            {muteRules.map((rule) => (
              <div key={rule.id} className="mini-list__row">
                <span>
                  {rule.term} {rule.isEnabled ? '' : '(off)'}
                </span>
                <form action="/api/preferences/mutes" method="post">
                  <input
                    type="hidden"
                    name="intent"
                    value={rule.isEnabled ? 'disable' : 'enable'}
                  />
                  <input type="hidden" name="ruleId" value={rule.id} />
                  <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                  <button className="text-button" type="submit">
                    {rule.isEnabled ? 'Pause' : 'Use'}
                  </button>
                </form>
                <form action="/api/preferences/mutes" method="post">
                  <input type="hidden" name="intent" value="delete" />
                  <input type="hidden" name="ruleId" value={rule.id} />
                  <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                  <button className="text-button" type="submit">
                    Delete
                  </button>
                </form>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h2>Maintenance</h2>
          <div className="toolbar">
            <form action="/api/maintenance/backup" method="post">
              <button className="button button--secondary" type="submit">
                Backup now
              </button>
            </form>
            <form action="/api/maintenance/vacuum" method="post">
              <button className="button button--secondary" type="submit">
                Optimize DB
              </button>
            </form>
            <form action="/api/maintenance/restore/verify" method="post">
              <button className="button button--secondary" type="submit">
                Verify restore
              </button>
            </form>
            {showAiFeatures ? (
              <form action="/api/ai/evals" method="post">
                <button className="button button--secondary" type="submit">
                  Run AI evals
                </button>
              </form>
            ) : null}
            <form action="/api/sources/quality/refresh" method="post">
              <button className="button button--secondary" type="submit">
                Score sources
              </button>
            </form>
            <form action="/api/sources/bulk" method="post">
              <input type="hidden" name="intent" value="pause-low-quality" />
              <button className="button button--secondary" type="submit">
                Pause low quality
              </button>
            </form>
          </div>
          <h3>Backups</h3>
          <div className="mini-list">
            {backupRuns.map((run) => (
              <div key={run.id} className="mini-list__row mini-list__row--block">
                <strong>{run.status}</strong>
                <span>{run.finishedAt}</span>
                <span>{run.sizeBytes} bytes</span>
                {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
              </div>
            ))}
          </div>
          <h3>Restore Checks</h3>
          <div className="mini-list">
            {restoreRuns.map((run) => (
              <div key={run.id} className="mini-list__row mini-list__row--block">
                <strong>{run.status}</strong>
                <span>{run.finishedAt}</span>
                <span>integrity {run.integrityCheck}</span>
                {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
              </div>
            ))}
          </div>
          {showAiFeatures ? (
            <>
              <h3>AI Evals</h3>
              <div className="mini-list">
                {evalRuns.map((run) => (
                  <div key={run.id} className="mini-list__row mini-list__row--block">
                    <strong>{run.status}</strong>
                    <span>
                      {run.casesPassed}/{run.casesRun} passed
                    </span>
                    <span>{run.finishedAt}</span>
                    {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
                  </div>
                ))}
              </div>
            </>
          ) : null}
          <h3>Metrics</h3>
          <div className="mini-list">
            {metrics.map((metric) => (
              <div key={metric.id} className="mini-list__row mini-list__row--block">
                <strong>{metric.name}</strong>
                <span>
                  {metric.value} {metric.unit}
                </span>
                <span>{metric.recordedAt}</span>
              </div>
            ))}
          </div>
        </section>
      </section>

      {showAiFeatures ? (
        <section className="management-grid" aria-label="AI review tools">
          <section className="panel">
            <h2>AI Review Tools</h2>
            <div className="toolbar">
              <form action="/api/ai/prompts/compare" method="post">
                <button className="button button--secondary" type="submit">
                  Compare prompts
                </button>
              </form>
              <form action="/api/ai/similarity" method="post">
                <button className="button button--secondary" type="submit">
                  Refresh similarity
                </button>
              </form>
              <form action="/api/ai/export" method="post">
                <button className="button button--secondary" type="submit">
                  Export drafts
                </button>
              </form>
            </div>
            <h3>Prompt Comparisons</h3>
            <div className="mini-list">
              {promptComparisons.map((comparison) => (
                <div key={comparison.id} className="mini-list__row mini-list__row--block">
                  <strong>{comparison.status}</strong>
                  <span>{comparison.summary}</span>
                  <span>{comparison.createdAt}</span>
                </div>
              ))}
            </div>
            <h3>Brief History</h3>
            <div className="mini-list">
              {dailyBriefHistory.map((brief) => (
                <div key={brief.runId} className="mini-list__row mini-list__row--block">
                  <strong>{brief.title}</strong>
                  <span>{brief.generatedForDate}</span>
                  <span>{brief.summary}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>Similar Items</h2>
            <div className="mini-list">
              {similarities.map((similarity) => (
                <div
                  key={`${similarity.itemId}-${similarity.similarItemId}`}
                  className="mini-list__row mini-list__row--block"
                >
                  <strong>{similarity.score}/100</strong>
                  <span>{similarity.itemTitle}</span>
                  <span>{similarity.similarTitle}</span>
                  <span>{similarity.reason}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2>Content Exports</h2>
            <div className="mini-list">
              {contentExports.map((contentExport) => (
                <div key={contentExport.id} className="mini-list__row mini-list__row--block">
                  <strong>{contentExport.title}</strong>
                  <span>{contentExport.createdAt}</span>
                  <a href={`/api/ai/export?id=${contentExport.id}`}>Download Markdown</a>
                </div>
              ))}
            </div>
          </section>
        </section>
      ) : null}

      <section className="panel source-panel">
        <h2>Source Health</h2>
        {sourceQuality.length === 0 ? null : (
          <div className="source-quality-grid" aria-label="Source quality snapshots">
            {sourceQuality.map((quality) => (
              <div key={quality.sourceId} className="source-card">
                <strong>{quality.sourceName}</strong>
                <span>
                  {quality.recommendation}, quality {quality.qualityScore}, stale{' '}
                  {quality.staleScore}
                </span>
                <span>{quality.reason}</span>
                <span>{quality.computedAt}</span>
              </div>
            ))}
          </div>
        )}
        <div className="source-grid">
          {Array.from(sourceMap.values()).map((source) => (
            <div key={source.id} className="source-card">
              <strong>{source.name}</strong>
              <a href={source.url} rel="noreferrer" target="_blank">
                {source.kind}
              </a>
              <span>{source.isEnabled ? source.status : 'disabled'}</span>
              <span>{source.itemsSeen} last seen</span>
              <span>{source.consecutiveFailures} consecutive failures</span>
              {source.cooldownUntil === null ? null : (
                <span>cooldown until {source.cooldownUntil}</span>
              )}
              {source.lastFetchedAt === null ? null : <span>fetched {source.lastFetchedAt}</span>}
              <span>test {source.lastTestStatus}</span>
              {source.lastTestedAt === null ? null : <span>tested {source.lastTestedAt}</span>}
              {source.lastTestError === null ? null : <span>{source.lastTestError}</span>}
              {source.lastError === null ? null : <span>{source.lastError}</span>}
              <p className="item-card__tags">
                {source.pillars.slice(0, 5).map((pillar) => (
                  <span key={pillar} className="keyword">
                    {pillar}
                  </span>
                ))}
                {source.isUserManaged ? <span className="keyword">owner</span> : null}
              </p>
              <div className="feedback-row">
                <form action="/api/sources" method="post">
                  <input type="hidden" name="intent" value="test" />
                  <input type="hidden" name="sourceId" value={source.id} />
                  <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                  <button className="text-button" type="submit">
                    Test
                  </button>
                </form>
                <form action="/api/sources" method="post">
                  <input
                    type="hidden"
                    name="intent"
                    value={source.isEnabled ? 'disable' : 'enable'}
                  />
                  <input type="hidden" name="sourceId" value={source.id} />
                  <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                  <button className="text-button" type="submit">
                    {source.isEnabled ? 'Disable' : 'Enable'}
                  </button>
                </form>
                <form action="/api/sources" method="post">
                  <input type="hidden" name="intent" value="remove" />
                  <input type="hidden" name="sourceId" value={source.id} />
                  <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                  <button className="text-button" type="submit">
                    {source.isUserManaged ? 'Remove' : 'Hide'}
                  </button>
                </form>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
