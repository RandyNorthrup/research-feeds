import type { latestBackupRuns } from '@/lib/maintenance/backup';
import type { latestRestoreRuns } from '@/lib/maintenance/restore';
import type { latestMetrics } from '@/lib/metrics/service';
import type { latestSourceScanRuns } from '@/lib/sources/ai-scan';
import type { listSourceQualitySnapshots } from '@/lib/sources/quality';

type BackupRun = ReturnType<typeof latestBackupRuns>[number];
type RestoreRun = ReturnType<typeof latestRestoreRuns>[number];
type Metric = ReturnType<typeof latestMetrics>[number];
type SourceScanRun = ReturnType<typeof latestSourceScanRuns>[number];
type SourceQuality = ReturnType<typeof listSourceQualitySnapshots>[number];

export type SourceStatusRow = {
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
};

type StatusViewProps = {
  backupRuns: readonly BackupRun[];
  metrics: readonly Metric[];
  restoreRuns: readonly RestoreRun[];
  selectedPillarParam: string;
  sourceScanRuns: readonly SourceScanRun[];
  sourceQuality: readonly SourceQuality[];
  sources: readonly SourceStatusRow[];
};

const MAX_SOURCE_PILLAR_TAGS = 3;
const MAX_STATUS_DETAIL_ROWS = 6;
const MAX_STATUS_SOURCE_ROWS = 14;
const STATUS_VIEW = 'status';
const EMPTY_COUNT = 0;

function statusTileTone(isHealthy: boolean): string {
  return isHealthy ? 'status-tile status-tile--success' : 'status-tile status-tile--warning';
}

function sourceStateClass(source: SourceStatusRow): string {
  if (!source.isEnabled) {
    return 'source-state source-state--disabled';
  }

  if (source.status === 'success') {
    return 'source-state source-state--success';
  }

  if (source.status === 'failed') {
    return 'source-state source-state--failed';
  }

  return 'source-state source-state--neutral';
}

function sourceStateText(source: SourceStatusRow): string {
  return source.isEnabled ? source.status : 'disabled';
}

function sourcePillarText(source: SourceStatusRow): string {
  const visiblePillars = source.pillars.slice(0, MAX_SOURCE_PILLAR_TAGS);
  const overflowCount = Math.max(0, source.pillars.length - MAX_SOURCE_PILLAR_TAGS);
  const pillarText = visiblePillars.length === EMPTY_COUNT ? 'No areas' : visiblePillars.join(', ');
  return overflowCount === EMPTY_COUNT ? pillarText : `${pillarText}, +${overflowCount}`;
}

function sourceNeedsReview(source: SourceStatusRow): boolean {
  return (
    !source.isEnabled ||
    source.status === 'failed' ||
    source.lastTestStatus === 'failed' ||
    source.consecutiveFailures > EMPTY_COUNT ||
    source.cooldownUntil !== null
  );
}

function sourcePriority(source: SourceStatusRow): number {
  if (source.status === 'failed' || source.lastTestStatus === 'failed') {
    return 0;
  }

  if (source.consecutiveFailures > EMPTY_COUNT || source.cooldownUntil !== null) {
    return 1;
  }

  if (!source.isEnabled) {
    return 2;
  }

  if (source.status !== 'success') {
    return 3;
  }

  return 4;
}

function sourceReviewDetail(source: SourceStatusRow): string {
  if (!source.isEnabled) {
    return 'paused';
  }

  if (source.lastError !== null) {
    return source.lastError;
  }

  if (source.lastTestError !== null) {
    return source.lastTestError;
  }

  if (source.cooldownUntil !== null) {
    return `cooldown until ${source.cooldownUntil}`;
  }

  return `${source.itemsSeen} seen, ${source.consecutiveFailures} failures`;
}

function SourceReviewRow({
  selectedPillarParam,
  source,
}: {
  selectedPillarParam: string;
  source: SourceStatusRow;
}) {
  return (
    <div className="source-review-row" role="listitem">
      <div className="source-review-main">
        <strong>{source.name}</strong>
        <span>{sourcePillarText(source)}</span>
        <a href={source.url} rel="noreferrer" target="_blank">
          {source.kind}
        </a>
      </div>
      <div className="source-review-state">
        <span className={sourceStateClass(source)}>{sourceStateText(source)}</span>
        <small>test {source.lastTestStatus}</small>
      </div>
      <p className="source-review-detail">{sourceReviewDetail(source)}</p>
      <div className="source-health-actions">
        <form action="/api/sources" method="post">
          <input type="hidden" name="intent" value="test" />
          <input type="hidden" name="returnView" value={STATUS_VIEW} />
          <input type="hidden" name="sourceId" value={source.id} />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <button className="text-button" type="submit">
            Test
          </button>
        </form>
        <form action="/api/sources" method="post">
          <input type="hidden" name="intent" value={source.isEnabled ? 'disable' : 'enable'} />
          <input type="hidden" name="returnView" value={STATUS_VIEW} />
          <input type="hidden" name="sourceId" value={source.id} />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <button className="text-button" type="submit">
            {source.isEnabled ? 'Disable' : 'Enable'}
          </button>
        </form>
        <form action="/api/sources" method="post">
          <input type="hidden" name="intent" value="remove" />
          <input type="hidden" name="returnView" value={STATUS_VIEW} />
          <input type="hidden" name="sourceId" value={source.id} />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <button className="text-button" type="submit">
            {source.isUserManaged ? 'Remove' : 'Hide'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function StatusView({
  backupRuns,
  metrics,
  restoreRuns,
  selectedPillarParam,
  sourceScanRuns,
  sourceQuality,
  sources,
}: StatusViewProps) {
  const enabledSources = sources.filter((source) => source.isEnabled);
  const healthySources = enabledSources.filter((source) => source.status === 'success');
  const failedSources = enabledSources.filter((source) => source.status === 'failed');
  const disabledSources = sources.filter((source) => !source.isEnabled);
  const ownerSources = sources.filter((source) => source.isUserManaged);
  const lowQualitySources = sourceQuality.filter(
    (quality) => quality.recommendation === 'pause' || quality.recommendation === 'review',
  );
  const reviewSources = sources
    .filter((source) => sourceNeedsReview(source))
    .toSorted((left, right) => sourcePriority(left) - sourcePriority(right));
  const visibleReviewSources = (reviewSources.length === EMPTY_COUNT ? sources : reviewSources)
    .toSorted((left, right) => sourcePriority(left) - sourcePriority(right))
    .slice(0, MAX_STATUS_SOURCE_ROWS);
  const visibleMetrics = metrics.slice(0, MAX_STATUS_DETAIL_ROWS);
  const visibleSourceQuality = sourceQuality.slice(0, MAX_STATUS_DETAIL_ROWS);
  const activityCount = backupRuns.length + restoreRuns.length + sourceScanRuns.length;

  return (
    <div className="status-dashboard">
      <section className="status-overview" aria-label="Status overview">
        <div className={statusTileTone(failedSources.length === EMPTY_COUNT)}>
          <span>source failures</span>
          <strong>{failedSources.length}</strong>
          <small>{healthySources.length} healthy enabled sources</small>
        </div>
        <div className={statusTileTone(enabledSources.length > EMPTY_COUNT)}>
          <span>enabled sources</span>
          <strong>{enabledSources.length}</strong>
          <small>{disabledSources.length} paused or hidden</small>
        </div>
        <div className={statusTileTone(reviewSources.length === EMPTY_COUNT)}>
          <span>review queue</span>
          <strong>{reviewSources.length}</strong>
          <small>{lowQualitySources.length} quality flags</small>
        </div>
        <div className="status-tile status-tile--neutral">
          <span>owner sources</span>
          <strong>{ownerSources.length}</strong>
          <small>{sources.length} total source records</small>
        </div>
      </section>

      <section className="panel status-section status-command-center status-section--wide">
        <div className="section-heading">
          <h3>Operations</h3>
        </div>
        <div className="status-action-grid">
          <div className="status-action-group">
            <h4>Database</h4>
            <div className="maintenance-actions">
              <form action="/api/maintenance/vacuum" method="post">
                <input type="hidden" name="returnView" value={STATUS_VIEW} />
                <button className="button button--secondary" type="submit">
                  Optimize DB
                </button>
              </form>
              <form action="/api/maintenance/restore/verify" method="post">
                <input type="hidden" name="returnView" value={STATUS_VIEW} />
                <button className="button button--secondary" type="submit">
                  Verify restore
                </button>
              </form>
            </div>
          </div>
          <div className="status-action-group">
            <h4>Sources</h4>
            <div className="maintenance-actions">
              <form action="/api/sources/quality/refresh" method="post">
                <input type="hidden" name="returnView" value={STATUS_VIEW} />
                <button className="button button--secondary" type="submit">
                  Score sources
                </button>
              </form>
              <form action="/api/sources/scan" method="post">
                <input type="hidden" name="returnView" value={STATUS_VIEW} />
                <button className="button button--secondary" type="submit">
                  Run source scan
                </button>
              </form>
              <form action="/api/sources/bulk" method="post">
                <input type="hidden" name="intent" value="pause-low-quality" />
                <input type="hidden" name="returnView" value={STATUS_VIEW} />
                <button className="button button--secondary" type="submit">
                  Pause low quality
                </button>
              </form>
            </div>
          </div>
        </div>
        <details className="status-disclosure">
          <summary>
            <span>Recent activity</span>
            <small>{activityCount} recorded runs</small>
          </summary>
          <div className="status-run-grid">
            <div className="status-run-block">
              <h4>Source Scans</h4>
              <div className="mini-list">
                {sourceScanRuns.length === EMPTY_COUNT ? (
                  <p className="empty">No source scans recorded.</p>
                ) : (
                  sourceScanRuns.slice(0, MAX_STATUS_DETAIL_ROWS).map((run) => (
                    <div key={run.runId} className="mini-list__row mini-list__row--block">
                      <strong>{run.status}</strong>
                      <span>
                        {run.suggestionsCreated} suggestions from {run.candidatesFound} candidates
                      </span>
                      <span>{run.sourcesRemoved} removed or paused</span>
                      <span>
                        {run.model}, reasoning {run.reasoningEffort}
                      </span>
                      {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="status-run-block">
              <h4>Backups</h4>
              <div className="mini-list">
                {backupRuns.length === EMPTY_COUNT ? (
                  <p className="empty">No backup runs recorded.</p>
                ) : (
                  backupRuns.slice(0, MAX_STATUS_DETAIL_ROWS).map((run) => (
                    <div key={run.id} className="mini-list__row mini-list__row--block">
                      <strong>{run.status}</strong>
                      <span>{run.finishedAt}</span>
                      <span>{run.sizeBytes} bytes</span>
                      {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
                    </div>
                  ))
                )}
              </div>
            </div>
            <div className="status-run-block">
              <h4>Restore Checks</h4>
              <div className="mini-list">
                {restoreRuns.length === EMPTY_COUNT ? (
                  <p className="empty">No restore checks recorded.</p>
                ) : (
                  restoreRuns.slice(0, MAX_STATUS_DETAIL_ROWS).map((run) => (
                    <div key={run.id} className="mini-list__row mini-list__row--block">
                      <strong>{run.status}</strong>
                      <span>{run.finishedAt}</span>
                      <span>integrity {run.integrityCheck}</span>
                      {run.errorMessage === null ? null : <span>{run.errorMessage}</span>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </details>
      </section>

      <div className="status-detail-grid status-section--wide">
        <section className="panel status-section">
          <h3>Metrics</h3>
          {metrics.length === EMPTY_COUNT ? (
            <p className="empty">No metrics recorded yet.</p>
          ) : (
            <div className="metric-grid">
              {visibleMetrics.map((metric) => (
                <div key={metric.id} className="metric-row">
                  <strong>{metric.name}</strong>
                  <span>
                    {metric.value} {metric.unit}
                  </span>
                  <small>{metric.recordedAt}</small>
                </div>
              ))}
              {metrics.length > visibleMetrics.length ? (
                <p className="status-more-note">
                  Showing {visibleMetrics.length} of {metrics.length} metrics.
                </p>
              ) : null}
            </div>
          )}
        </section>

        <section className="panel status-section">
          <h3>Source Quality</h3>
          {sourceQuality.length === EMPTY_COUNT ? (
            <p className="empty">No source quality snapshots recorded.</p>
          ) : (
            <div className="quality-list" aria-label="Source quality snapshots">
              {visibleSourceQuality.map((quality) => (
                <div key={quality.sourceId} className="quality-row">
                  <strong>{quality.sourceName}</strong>
                  <span>{quality.recommendation}</span>
                  <span>
                    quality {quality.qualityScore}, stale {quality.staleScore}
                  </span>
                  <small>{quality.reason}</small>
                </div>
              ))}
              {sourceQuality.length > visibleSourceQuality.length ? (
                <p className="status-more-note">
                  Showing {visibleSourceQuality.length} of {sourceQuality.length} snapshots.
                </p>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <section className="panel status-section status-section--wide status-source-review">
        <div className="section-heading">
          <div>
            <h3>Source Review</h3>
            <p className="muted">
              Showing {visibleReviewSources.length} priority sources from {sources.length} total.
            </p>
          </div>
        </div>
        <div className="source-review-summary" aria-label="Source review summary">
          <span>{failedSources.length} failed</span>
          <span>{disabledSources.length} paused</span>
          <span>{healthySources.length} healthy</span>
          <span>{sourceQuality.length} quality scored</span>
        </div>
        <div className="source-review-list" role="list" aria-label="Priority source review list">
          {visibleReviewSources.map((source) => (
            <SourceReviewRow
              key={source.id}
              selectedPillarParam={selectedPillarParam}
              source={source}
            />
          ))}
        </div>
        <details className="status-disclosure status-disclosure--source-list">
          <summary>
            <span>All source records</span>
            <small>{sources.length} total</small>
          </summary>
          <div
            aria-label="All source records"
            className="source-review-list source-review-list--all"
            role="list"
          >
            {sources.length === EMPTY_COUNT ? (
              <p className="empty">No sources recorded.</p>
            ) : (
              sources.map((source) => (
                <SourceReviewRow
                  key={source.id}
                  selectedPillarParam={selectedPillarParam}
                  source={source}
                />
              ))
            )}
          </div>
        </details>
      </section>
    </div>
  );
}
