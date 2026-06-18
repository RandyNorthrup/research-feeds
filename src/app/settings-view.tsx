import type { AppSettingsSummary, MuteRuleSummary } from '@/lib/dashboard/preferences';
import type { SourceSuggestionSummary } from '@/lib/sources/suggestions';

type SettingsViewProps = {
  appSettings: AppSettingsSummary;
  muteRules: readonly MuteRuleSummary[];
  selectedPillarParam: string;
  selectedPillars: readonly string[];
  sourceSuggestions: readonly SourceSuggestionSummary[];
};

const OPML_TEXTAREA_ROWS = 5;
const SETTINGS_VIEW = 'settings';

function selectedPillarInputs(selectedPillars: readonly string[]) {
  return selectedPillars.map((pillarSlug) => (
    <input key={pillarSlug} type="hidden" name="pillarSlugs" value={pillarSlug} />
  ));
}

function openAiStatusText(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'API key not configured.';
  }

  if (appSettings.openAiApiKeyReady) {
    return appSettings.openAiApiKeyTestedAt === null
      ? 'API key active.'
      : `API key active. Last test ${appSettings.openAiApiKeyTestedAt}.`;
  }

  if (appSettings.openAiApiKeyTestStatus === 'failed') {
    return appSettings.openAiApiKeyTestError === null
      ? 'API key configured. Last test failed.'
      : `API key configured. Last test failed: ${appSettings.openAiApiKeyTestError}`;
  }

  return 'API key configured. Test it before AI buttons appear.';
}

export function SettingsView({
  appSettings,
  muteRules,
  selectedPillarParam,
  selectedPillars,
  sourceSuggestions,
}: SettingsViewProps) {
  return (
    <div className="tab-grid tab-grid--settings">
      <section className="panel">
        <h3>Add Source</h3>
        <form className="stacked-form" action="/api/sources" method="post">
          <input type="hidden" name="intent" value="create" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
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
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          {selectedPillarInputs(selectedPillars)}
          <label>
            OPML
            <textarea name="opml" rows={OPML_TEXTAREA_ROWS} placeholder='<opml version="2.0">...' />
          </label>
          <button className="button button--secondary" type="submit">
            Import OPML
          </button>
        </form>
        <a className="badge badge--link" href="/api/sources/opml">
          Export OPML
        </a>
        <form className="stacked-form" action="/api/sources/discover" method="get" target="_blank">
          <label>
            Website URL
            <input name="url" placeholder="https://example.com" />
          </label>
          <button className="text-button" type="submit">
            Find feeds
          </button>
        </form>
        <form className="stacked-form" action="/api/sources/suggest" method="post">
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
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
                    <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
                    <input type="hidden" name="suggestionId" value={suggestion.id} />
                    <button className="text-button" type="submit">
                      Approve
                    </button>
                  </form>
                  <form action="/api/sources/suggestions" method="post">
                    <input type="hidden" name="intent" value="reject" />
                    <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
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
        <h3>Mute Rules</h3>
        <form className="inline-form" action="/api/preferences/mutes" method="post">
          <input type="hidden" name="intent" value="add" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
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
                <input type="hidden" name="intent" value={rule.isEnabled ? 'disable' : 'enable'} />
                <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
                <input type="hidden" name="ruleId" value={rule.id} />
                <input type="hidden" name="returnPillars" value={selectedPillarParam} />
                <button className="text-button" type="submit">
                  {rule.isEnabled ? 'Pause' : 'Use'}
                </button>
              </form>
              <form action="/api/preferences/mutes" method="post">
                <input type="hidden" name="intent" value="delete" />
                <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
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
        <h3>OpenAI</h3>
        <p className="muted">{openAiStatusText(appSettings)}</p>
        <form className="stacked-form" action="/api/preferences/settings" method="post">
          <input type="hidden" name="intent" value="save-openai-key" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <label>
            API key
            <input autoComplete="off" name="openAiApiKey" placeholder="sk-..." type="password" />
          </label>
          <button className="button" type="submit">
            Save and test API key
          </button>
        </form>
        {appSettings.openAiApiKeyConfigured ? (
          <div className="feedback-row">
            <form action="/api/preferences/settings" method="post">
              <input type="hidden" name="intent" value="test-openai-key" />
              <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
              <button className="text-button" type="submit">
                Test API key
              </button>
            </form>
            {appSettings.openAiApiKeyStored ? (
              <form action="/api/preferences/settings" method="post">
                <input type="hidden" name="intent" value="clear-openai-key" />
                <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
                <button className="text-button" type="submit">
                  Clear stored key
                </button>
              </form>
            ) : null}
          </div>
        ) : null}
      </section>

      <section className="panel">
        <h3>Classification</h3>
        <form className="stacked-form" action="/api/preferences/settings" method="post">
          <input type="hidden" name="intent" value="update-classification" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <input type="hidden" name="keywordPillarFallbackEnabled" value="false" />
          <label className="check-row">
            <input
              defaultChecked={appSettings.keywordPillarFallbackEnabled}
              name="keywordPillarFallbackEnabled"
              type="checkbox"
              value="true"
            />
            <span>Keyword fallback</span>
          </label>
          <button className="button button--secondary" type="submit">
            Save classification
          </button>
        </form>
      </section>
    </div>
  );
}
