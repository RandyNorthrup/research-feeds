import type { latestBackupRuns } from '@/lib/maintenance/backup';
import type { latestRestoreRuns } from '@/lib/maintenance/restore';
import type { latestMetrics } from '@/lib/metrics/service';
import type { listSourceQualitySnapshots } from '@/lib/sources/quality';

type BackupRun = ReturnType<typeof latestBackupRuns>[number];
type RestoreRun = ReturnType<typeof latestRestoreRuns>[number];
type Metric = ReturnType<typeof latestMetrics>[number];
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
  sourceQuality: readonly SourceQuality[];
  sources: readonly SourceStatusRow[];
};

const MAX_SOURCE_PILLAR_TAGS = 5;
const STATUS_VIEW = 'status';

export function StatusView({
  backupRuns,
  metrics,
  restoreRuns,
  selectedPillarParam,
  sourceQuality,
  sources,
}: StatusViewProps) {
  return (
    <div className="tab-grid tab-grid--status">
      <section className="panel">
        <h3>Maintenance</h3>
        <div className="toolbar">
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
          <form action="/api/sources/quality/refresh" method="post">
            <input type="hidden" name="returnView" value={STATUS_VIEW} />
            <button className="button button--secondary" type="submit">
              Score sources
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
        <h4>Backups</h4>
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
        <h4>Restore Checks</h4>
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
      </section>

      <section className="panel">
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

      <section className="panel status-panel--wide">
        <h3>Source Health</h3>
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
          {sources.map((source) => (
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
                {source.pillars.slice(0, MAX_SOURCE_PILLAR_TAGS).map((pillar) => (
                  <span key={pillar} className="keyword">
                    {pillar}
                  </span>
                ))}
                {source.isUserManaged ? <span className="keyword">owner</span> : null}
              </p>
              <div className="feedback-row">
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
                  <input
                    type="hidden"
                    name="intent"
                    value={source.isEnabled ? 'disable' : 'enable'}
                  />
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
          ))}
        </div>
      </section>
    </div>
  );
}
