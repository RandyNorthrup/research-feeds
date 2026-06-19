import type { ReactNode } from 'react';

import type { AppSettingsSummary, MuteRuleSummary } from '@/lib/dashboard/preferences';
import { supportedRefreshTimeZones } from '@/lib/scheduler/daily-refresh';
import type { SourceSuggestionSummary } from '@/lib/sources/suggestions';
import { KeywordFallbackToggle } from './keyword-fallback-toggle';

type SettingsViewProps = {
  appSettings: AppSettingsSummary;
  muteRules: readonly MuteRuleSummary[];
  selectedPillarParam: string;
  selectedPillars: readonly string[];
  sourceSuggestions: readonly SourceSuggestionSummary[];
};

type FormFieldProps = {
  children: ReactNode;
  htmlFor: string;
  label: string;
  tooltip?: string;
};

const OPML_TEXTAREA_ROWS = 5;
const SETTINGS_VIEW = 'settings';
const EMPTY_COUNT = 0;
const REFRESH_TIME_ZONES = supportedRefreshTimeZones();

function selectedPillarInputs(selectedPillars: readonly string[]) {
  return selectedPillars.map((pillarSlug) => (
    <input key={pillarSlug} type="hidden" name="pillarSlugs" value={pillarSlug} />
  ));
}

function Tooltip({ label }: { label: string }) {
  return (
    <span className="help-tooltip" data-tooltip={label} tabIndex={0}>
      <span className="sr-only">{label}</span>?
    </span>
  );
}

function FormField({ children, htmlFor, label, tooltip }: FormFieldProps) {
  return (
    <div className="form-field">
      <div className="field-label-row">
        <label htmlFor={htmlFor}>{label}</label>
        {tooltip === undefined ? null : <Tooltip label={tooltip} />}
      </div>
      {children}
    </div>
  );
}

function openAiStatusText(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'Not configured';
  }

  if (appSettings.openAiApiKeyReady) {
    return 'Ready';
  }

  if (appSettings.openAiApiKeyTestStatus === 'failed') {
    return 'Test failed';
  }

  return 'Needs test';
}

function openAiStatusDetail(appSettings: AppSettingsSummary): string {
  if (!appSettings.openAiApiKeyConfigured) {
    return 'No key stored.';
  }

  if (appSettings.openAiApiKeyReady) {
    return appSettings.openAiApiKeyTestedAt === null
      ? 'Key active.'
      : `Last test ${appSettings.openAiApiKeyTestedAt}.`;
  }

  if (appSettings.openAiApiKeyTestStatus === 'failed') {
    return appSettings.openAiApiKeyTestError === null
      ? 'Last key test failed.'
      : appSettings.openAiApiKeyTestError;
  }

  return 'Run a connection test before AI controls appear.';
}

function statusToneClass(tone: 'neutral' | 'success' | 'warning'): string {
  return `status-tile status-tile--${tone}`;
}

export function SettingsView({
  appSettings,
  muteRules,
  selectedPillarParam,
  selectedPillars,
  sourceSuggestions,
}: SettingsViewProps) {
  const openAiStatus = openAiStatusText(appSettings);
  const openAiTone = appSettings.openAiApiKeyReady
    ? 'success'
    : appSettings.openAiApiKeyConfigured
      ? 'warning'
      : 'neutral';

  return (
    <div className="settings-layout">
      <section className="settings-overview" aria-label="Settings status">
        <div className="status-tile status-tile--success">
          <span>daily refresh</span>
          <strong>{appSettings.dailyRefreshTime}</strong>
          <small>{appSettings.dailyRefreshTimeZone}</small>
        </div>
        <div className={statusToneClass(openAiTone)}>
          <span>OpenAI</span>
          <strong>{openAiStatus}</strong>
          <small>{openAiStatusDetail(appSettings)}</small>
        </div>
        <div
          className={statusToneClass(
            appSettings.keywordPillarFallbackEnabled ? 'warning' : 'success',
          )}
        >
          <span>keyword fallback</span>
          <strong>{appSettings.keywordPillarFallbackEnabled ? 'On' : 'Off'}</strong>
          <small>
            {appSettings.keywordPillarFallbackMode === 'automatic'
              ? 'Automatic mode.'
              : 'Manual override active.'}{' '}
            {appSettings.keywordPillarFallbackEnabled
              ? 'Keyword labels can supplement AI labels.'
              : 'AI and source labels drive classification.'}
          </small>
        </div>
        <div className="status-tile status-tile--neutral">
          <span>muted terms</span>
          <strong>{muteRules.length}</strong>
          <small>
            {muteRules.length === EMPTY_COUNT ? 'No muted terms.' : 'Active rules saved.'}
          </small>
        </div>
      </section>

      <section className="panel settings-section">
        <div className="section-heading">
          <div>
            <h3>Automation</h3>
            <p className="muted">
              Daily refresh runs at {appSettings.dailyRefreshTime}{' '}
              {appSettings.dailyRefreshTimeZone}.
            </p>
          </div>
        </div>
        <form className="settings-form" action="/api/preferences/settings" method="post">
          <input type="hidden" name="intent" value="update-refresh-schedule" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <div className="form-grid form-grid--two">
            <FormField
              htmlFor="dailyRefreshTime"
              label="Daily refresh time"
              tooltip="Local time when Docker worker refreshes feeds once per day."
            >
              <input
                defaultValue={appSettings.dailyRefreshTime}
                id="dailyRefreshTime"
                name="dailyRefreshTime"
                required
                type="time"
              />
            </FormField>
            <FormField
              htmlFor="dailyRefreshTimeZone"
              label="Time zone"
              tooltip="IANA time zone used to convert daily refresh time inside the container."
            >
              <select
                defaultValue={appSettings.dailyRefreshTimeZone}
                id="dailyRefreshTimeZone"
                name="dailyRefreshTimeZone"
                required
              >
                {REFRESH_TIME_ZONES.map((timeZone) => (
                  <option key={timeZone} value={timeZone}>
                    {timeZone}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          <button className="button button--secondary" type="submit">
            Save refresh schedule
          </button>
        </form>

        <div className="field-label-row field-label-row--standalone">
          <KeywordFallbackToggle enabled={appSettings.keywordPillarFallbackEnabled} />
          <Tooltip label="Automatic mode turns keyword fallback on when no OpenAI key is configured, and off when one is configured. Changing the checkbox saves a manual override." />
        </div>
      </section>

      <section className="panel settings-section">
        <div className="section-heading">
          <div>
            <h3>AI & Sharing</h3>
            <p className="muted">{openAiStatusDetail(appSettings)}</p>
          </div>
        </div>
        <form className="settings-form" action="/api/preferences/settings" method="post">
          <input type="hidden" name="intent" value="save-openai-key" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <FormField
            htmlFor="openAiApiKey"
            label="API key"
            tooltip="Stored locally in app settings and tested before AI summary or share buttons appear."
          >
            <input
              autoComplete="off"
              id="openAiApiKey"
              name="openAiApiKey"
              placeholder="sk-..."
              type="password"
            />
          </FormField>
          <button className="button" type="submit">
            Save and test API key
          </button>
        </form>
        {appSettings.openAiApiKeyConfigured ? (
          <div className="settings-action-row">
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

      <section className="panel settings-section settings-section--wide">
        <div className="section-heading">
          <div>
            <h3>Source Management</h3>
            <p className="muted">Manual feeds, OPML import/export, discovery, and suggestions.</p>
          </div>
        </div>
        <form className="settings-form" action="/api/sources" method="post">
          <input type="hidden" name="intent" value="create" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          {selectedPillarInputs(selectedPillars)}
          <h4>Add Source</h4>
          <div className="form-grid form-grid--two">
            <FormField htmlFor="sourceName" label="Name">
              <input id="sourceName" name="name" placeholder="Source name" />
            </FormField>
            <FormField htmlFor="sourceUrl" label="Feed URL">
              <input
                id="sourceUrl"
                name="url"
                placeholder="https://example.com/feed.xml"
                required
              />
            </FormField>
            <FormField htmlFor="sourceHomepageUrl" label="Homepage URL">
              <input id="sourceHomepageUrl" name="homepageUrl" placeholder="https://example.com" />
            </FormField>
            <FormField htmlFor="sourceDescription" label="Description">
              <input
                id="sourceDescription"
                name="description"
                placeholder="What this source covers"
              />
            </FormField>
          </div>
          <button className="button" type="submit">
            Save source
          </button>
        </form>

        <div className="settings-tool-grid">
          <form
            className="settings-form settings-form--divided"
            action="/api/sources/scan"
            method="post"
          >
            <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
            <div className="field-label-row">
              <h4>Weekly AI Source Scan</h4>
              <Tooltip label="Runs GPT-5.5 with high reasoning and web search to find official research source endpoints, validate suggestions, and assess repeated-failure sources for guarded removal." />
            </div>
            <p className="muted">
              Scheduled weekly in Docker. Manual runs create reviewable suggestions and pause or
              remove repeatedly failing sources after local guard checks.
            </p>
            <button
              className="button button--secondary"
              disabled={!appSettings.openAiApiKeyReady}
              type="submit"
            >
              Run source scan
            </button>
          </form>

          <form
            className="settings-form settings-form--divided"
            action="/api/sources/opml"
            method="post"
          >
            <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
            {selectedPillarInputs(selectedPillars)}
            <div className="field-label-row">
              <h4>OPML</h4>
              <Tooltip label="OPML is a feed-list file used by RSS readers for bulk import and export." />
            </div>
            <textarea
              id="sourceOpml"
              name="opml"
              rows={OPML_TEXTAREA_ROWS}
              placeholder='<opml version="2.0">...'
            />
            <div className="settings-action-row">
              <button className="button button--secondary" type="submit">
                Import OPML
              </button>
              <a className="text-button text-button--link" href="/api/sources/opml">
                Export OPML
              </a>
            </div>
          </form>

          <div className="settings-form settings-form--divided">
            <form
              className="settings-form"
              action="/api/sources/discover"
              method="get"
              target="_blank"
            >
              <FormField
                htmlFor="discoverWebsiteUrl"
                label="Find feeds"
                tooltip="Checks an official publisher, society, agency, or repository page for source endpoints without saving them."
              >
                <input id="discoverWebsiteUrl" name="url" placeholder="https://example.com" />
              </FormField>
              <button className="button button--secondary" type="submit">
                Find feeds
              </button>
            </form>
            <form className="settings-form" action="/api/sources/suggest" method="post">
              <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
              {selectedPillarInputs(selectedPillars)}
              <FormField
                htmlFor="suggestWebsiteUrl"
                label="Suggest feeds"
                tooltip="Creates reviewable source suggestions from an official publication page and selected disciplines."
              >
                <input id="suggestWebsiteUrl" name="websiteUrl" placeholder="https://example.com" />
              </FormField>
              <button className="button button--secondary" type="submit">
                Create suggestions
              </button>
            </form>
          </div>
        </div>

        {sourceSuggestions.length === EMPTY_COUNT ? null : (
          <div className="mini-list" aria-label="Source suggestions">
            {sourceSuggestions.map((suggestion) => (
              <div key={suggestion.id} className="mini-list__row mini-list__row--block">
                <strong>{suggestion.title}</strong>
                <a href={suggestion.sourceUrl} rel="noreferrer" target="_blank">
                  {suggestion.sourceUrl}
                </a>
                <span>
                  {suggestion.status}, validation {suggestion.validationStatus}, score{' '}
                  {suggestion.score}, {suggestion.reason}
                </span>
                {suggestion.evidenceUrl === null ? null : (
                  <a href={suggestion.evidenceUrl} rel="noreferrer" target="_blank">
                    Evidence
                  </a>
                )}
                <p className="item-card__tags">
                  {suggestion.pillarSlugs.map((pillarSlug) => (
                    <span key={pillarSlug} className="keyword">
                      {pillarSlug}
                    </span>
                  ))}
                </p>
                <div className="settings-action-row">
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

      <section className="panel settings-section settings-section--wide">
        <div className="section-heading">
          <div>
            <h3>Filtering</h3>
            <p className="muted">Muted terms hide matching articles from feed results.</p>
          </div>
        </div>
        <form className="inline-form" action="/api/preferences/mutes" method="post">
          <input type="hidden" name="intent" value="add" />
          <input type="hidden" name="returnView" value={SETTINGS_VIEW} />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <FormField
            htmlFor="muteTerm"
            label="Mute term"
            tooltip="Case-insensitive word or phrase to hide from feed titles and excerpts."
          >
            <input id="muteTerm" name="term" placeholder="term to mute" />
          </FormField>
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
    </div>
  );
}
