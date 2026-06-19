'use client';

import { useState, type FormEvent } from 'react';

import { ITEM_SAVED_EVENT } from './dashboard-client-events';

type ArticleSummaryPreview = {
  tldr: string;
  generatedAt: string;
};

type BaseCardItem = {
  id: string;
  title: string;
  url: string;
  sourceName: string;
  excerpt: string;
  pillarSlugs: readonly string[];
  articleSummary: ArticleSummaryPreview | null;
};

type FeedCardItem = BaseCardItem & {
  deterministicScore: number;
  aiScore: number | null;
  whyShown: string | null;
  confidence: number | null;
};

type SavedCardItem = BaseCardItem & {
  savedAt: string;
};

type FeedItemCardProps = {
  canSummarize: boolean;
  item: FeedCardItem | SavedCardItem;
  mode: 'feed' | 'saved';
  selectedPillarParam: string;
};

type SummaryResponse = {
  summary?: {
    tldr: string;
    generatedAt: string;
  };
  error?: string;
};

type ShareResponse = SummaryResponse & {
  share?: {
    mailtoHref: string;
  };
};

const AREA_CHIP_TONE_COUNT = 12;
const AREA_CHIP_HASH_SEED = 17;
const AREA_CHIP_HASH_MULTIPLIER = 31;
const ICONS8_THUMBS_UP_PATH =
  'M 24 4 C 22.824219 4 21.691406 4.726563 20.9375 5.90625 C 20.910156 5.945313 20.867188 5.960938 20.84375 6 L 9.6875 21.3125 C 8.570313 22.878906 8 24.699219 8 26.59375 L 8 36 C 8 40.945313 12.054688 45 17 45 L 36 45 C 37.515625 45 38.769531 44.386719 39.625 43.5625 C 40.480469 42.738281 41 41.722656 41 40.6875 C 41 39.832031 40.800781 39.128906 40.59375 38.59375 C 41.566406 38.070313 43 37.078125 43 34.8125 C 43 33.386719 42.308594 32.453125 41.625 31.84375 C 42.308594 31.171875 43 30.183594 43 28.6875 C 43 26.445313 41.578125 25.527344 40.75 25.09375 C 40.835938 24.578125 41 23.820313 41 22.90625 C 41 20.949219 39.152344 19.109375 36.4375 19.09375 C 36.429688 19.09375 36.414063 19.09375 36.40625 19.09375 C 33.300781 19.003906 25.800781 19 23.9375 19 C 24.269531 18.253906 24.511719 17.734375 25.125 16.34375 C 26.058594 14.226563 27.039063 12.007813 27.34375 11.15625 C 27.34375 11.152344 27.34375 11.128906 27.34375 11.125 C 27.613281 10.410156 28 9.703125 28 8.59375 C 28 7.050781 27.398438 5.847656 26.59375 5.09375 C 25.789063 4.339844 24.851563 4 24 4 Z M 24 6 C 24.246094 6 24.796875 6.167969 25.21875 6.5625 C 25.640625 6.957031 26 7.539063 26 8.59375 C 26 9.273438 25.796875 9.558594 25.46875 10.4375 C 25.46875 10.449219 25.46875 10.457031 25.46875 10.46875 C 25.269531 11.027344 24.25 13.410156 23.3125 15.53125 C 22.375 17.652344 21.5 19.59375 21.5 19.59375 C 21.363281 19.902344 21.390625 20.257813 21.574219 20.542969 C 21.757813 20.824219 22.070313 20.996094 22.40625 21 C 22.40625 21 33.035156 20.996094 36.375 21.09375 C 36.386719 21.09375 36.394531 21.09375 36.40625 21.09375 C 38.269531 21.09375 39 22.273438 39 22.90625 C 39 23.707031 38.71875 25.4375 38.71875 25.4375 C 38.644531 25.914063 38.921875 26.371094 39.375 26.53125 C 39.375 26.53125 41 27.054688 41 28.6875 C 41 30.152344 39.53125 31.03125 39.53125 31.03125 C 39.1875 31.214844 38.980469 31.578125 39 31.96875 C 39.019531 32.355469 39.261719 32.699219 39.625 32.84375 C 39.625 32.84375 41 33.347656 41 34.8125 C 41 36.460938 38.9375 37.25 38.9375 37.25 C 38.640625 37.355469 38.410156 37.597656 38.320313 37.898438 C 38.226563 38.199219 38.28125 38.527344 38.46875 38.78125 C 38.46875 38.78125 39 39.5 39 40.6875 C 39 40.953125 38.769531 41.625 38.25 42.125 C 37.730469 42.625 36.984375 43 36 43 L 17 43 C 13.144531 43 10 39.855469 10 36 L 10 26.59375 C 10 25.097656 10.441406 23.730469 11.3125 22.5 C 11.316406 22.492188 11.308594 22.476563 11.3125 22.46875 L 22.5 7.09375 C 22.523438 7.0625 22.542969 7.03125 22.5625 7 C 23.011719 6.253906 23.617188 6 24 6 Z';
const ICONS8_THUMBS_DOWN_PATH =
  'M 17 5 C 12.054688 5 8 9.054688 8 14 L 8 23.40625 C 8 25.300781 8.570313 27.121094 9.6875 28.6875 L 20.84375 44 C 20.867188 44.039063 20.910156 44.054688 20.9375 44.09375 C 21.691406 45.273438 22.824219 46 24 46 C 24.851563 46 25.789063 45.660156 26.59375 44.90625 C 27.398438 44.152344 28 42.949219 28 41.40625 C 28 40.285156 27.609375 39.667969 27.34375 38.875 C 27.042969 38.03125 26.0625 35.785156 25.125 33.65625 C 24.511719 32.265625 24.269531 31.746094 23.9375 31 C 25.800781 31 33.300781 30.996094 36.40625 30.90625 C 36.417969 30.90625 36.425781 30.90625 36.4375 30.90625 C 39.152344 30.890625 41 29.050781 41 27.09375 C 41 26.179688 40.835938 25.421875 40.75 24.90625 C 41.578125 24.472656 43 23.554688 43 21.3125 C 43 19.816406 42.308594 18.828125 41.625 18.15625 C 42.308594 17.546875 43 16.613281 43 15.1875 C 43 12.921875 41.566406 11.929688 40.59375 11.40625 C 40.800781 10.871094 41 10.167969 41 9.3125 C 41 8.277344 40.480469 7.261719 39.625 6.4375 C 38.769531 5.613281 37.515625 5 36 5 Z M 17 7 L 36 7 C 36.984375 7 37.730469 7.375 38.25 7.875 C 38.769531 8.375 39 9.046875 39 9.3125 C 39 10.5 38.46875 11.21875 38.46875 11.21875 C 38.28125 11.472656 38.226563 11.800781 38.320313 12.101563 C 38.410156 12.402344 38.640625 12.644531 38.9375 12.75 C 38.9375 12.75 41 13.539063 41 15.1875 C 41 16.652344 39.625 17.15625 39.625 17.15625 C 39.261719 17.300781 39.019531 17.644531 39 18.03125 C 38.980469 18.421875 39.1875 18.785156 39.53125 18.96875 C 39.53125 18.96875 41 19.847656 41 21.3125 C 41 22.945313 39.375 23.46875 39.375 23.46875 C 38.921875 23.628906 38.644531 24.085938 38.71875 24.5625 C 38.71875 24.5625 39 26.292969 39 27.09375 C 39 27.726563 38.269531 28.90625 36.40625 28.90625 C 36.394531 28.90625 36.386719 28.90625 36.375 28.90625 C 33.035156 29.003906 22.40625 29 22.40625 29 C 22.070313 29.003906 21.757813 29.175781 21.574219 29.457031 C 21.390625 29.742188 21.363281 30.097656 21.5 30.40625 C 21.5 30.40625 22.375 32.347656 23.3125 34.46875 C 24.25 36.589844 25.269531 38.972656 25.46875 39.53125 L 25.4375 39.53125 C 25.773438 40.535156 26 40.726563 26 41.40625 C 26 42.460938 25.640625 43.042969 25.21875 43.4375 C 24.796875 43.832031 24.246094 44 24 44 C 23.617188 44 23.011719 43.746094 22.5625 43 C 22.542969 42.96875 22.523438 42.9375 22.5 42.90625 L 11.3125 27.53125 C 11.308594 27.523438 11.316406 27.507813 11.3125 27.5 C 10.441406 26.269531 10 24.902344 10 23.40625 L 10 14 C 10 10.144531 13.144531 7 17 7 Z';

function isFeedItem(item: FeedCardItem | SavedCardItem): item is FeedCardItem {
  return 'deterministicScore' in item;
}

function stableAreaChipToneIndex(slug: string): number {
  let hash = AREA_CHIP_HASH_SEED;
  for (const character of slug) {
    hash = (hash * AREA_CHIP_HASH_MULTIPLIER + character.charCodeAt(0)) % AREA_CHIP_TONE_COUNT;
  }

  return hash;
}

function areaChipClassName(slug: string): string {
  return `keyword keyword--area keyword--area-tone-${stableAreaChipToneIndex(slug)}`;
}

function Icons8ButtonIcon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" className="button-icon" focusable="false" viewBox="0 0 50 50">
      <path d={path} />
    </svg>
  );
}

function savedLabel(item: SavedCardItem): string {
  return `saved ${item.savedAt}`;
}

function itemExportHref(itemId: string): string {
  const params = new URLSearchParams();
  params.set('itemId', itemId);
  return `/api/feed/export?${params.toString()}`;
}

export function FeedItemCard({ canSummarize, item, mode, selectedPillarParam }: FeedItemCardProps) {
  const [isHidden, setIsHidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [summary, setSummary] = useState(item.articleSummary);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  async function saveForLater(form: HTMLFormElement) {
    setIsSaving(true);
    const response = await fetch('/api/feedback', {
      method: 'POST',
      body: new FormData(form),
      headers: { accept: 'application/json' },
    });

    if (!response.ok) {
      setIsSaving(false);
      return;
    }

    setIsHidden(true);
    window.dispatchEvent(new Event(ITEM_SAVED_EVENT));
  }

  async function summarizeArticle() {
    setIsSummarizing(true);
    setSummaryError(null);
    try {
      const formData = new FormData();
      formData.set('itemId', item.id);
      const response = await fetch('/api/ai/summarize', {
        method: 'POST',
        body: formData,
        headers: { accept: 'application/json' },
      });
      const contentType = response.headers.get('content-type') ?? '';
      const body = contentType.includes('application/json')
        ? ((await response.json()) as SummaryResponse)
        : { error: 'Article summary returned an invalid response.' };

      if (!response.ok || body.summary === undefined) {
        setSummaryError(body.error ?? 'Article summary failed.');
        return;
      }

      setSummary({
        tldr: body.summary.tldr,
        generatedAt: body.summary.generatedAt,
      });
    } catch {
      setSummaryError('Article summary request failed.');
    } finally {
      setIsSummarizing(false);
    }
  }

  async function shareArticle() {
    setIsSharing(true);
    setSummaryError(null);
    try {
      const formData = new FormData();
      formData.set('itemId', item.id);
      const response = await fetch('/api/ai/summarize/share', {
        method: 'POST',
        body: formData,
        headers: { accept: 'application/json' },
      });
      const contentType = response.headers.get('content-type') ?? '';
      const body = contentType.includes('application/json')
        ? ((await response.json()) as ShareResponse)
        : { error: 'Article share returned an invalid response.' };

      if (!response.ok || body.share === undefined || body.summary === undefined) {
        setSummaryError(body.error ?? 'Article share failed.');
        return;
      }

      setSummary({
        tldr: body.summary.tldr,
        generatedAt: body.summary.generatedAt,
      });
      window.location.href = body.share.mailtoHref;
    } catch {
      setSummaryError('Article share request failed.');
    } finally {
      setIsSharing(false);
    }
  }

  if (isHidden) {
    return null;
  }

  return (
    <article className="item-card">
      <div className="item-card__header">
        <p className="item-card__source">{item.sourceName}</p>
        {isFeedItem(item) ? null : <p className="item-card__score">{savedLabel(item)}</p>}
      </div>
      <h3>
        <a href={item.url} rel="noreferrer" target="_blank">
          {item.title}
        </a>
      </h3>
      <p>{item.excerpt}</p>
      {!isFeedItem(item) || item.whyShown === null ? null : (
        <p className="why">Why shown: {item.whyShown}</p>
      )}
      {summary === null ? null : (
        <div className="summary-box" aria-label="AI summary">
          <strong>TLDR</strong>
          <p>{summary.tldr}</p>
        </div>
      )}
      {summaryError === null ? null : (
        <p className="summary-error" role="alert">
          {summaryError}
        </p>
      )}
      <p className="item-card__tags">
        {item.pillarSlugs.slice(0, 4).map((slug) => (
          <span key={slug} className={areaChipClassName(slug)}>
            {slug}
          </span>
        ))}
        {!isFeedItem(item) || item.confidence === null ? null : (
          <span className="keyword">confidence {item.confidence}</span>
        )}
      </p>
      <div className="feedback-row">
        {mode === 'feed' ? (
          <form
            action="/api/feedback"
            method="post"
            onSubmit={(event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              void saveForLater(event.currentTarget);
            }}
          >
            <input type="hidden" name="itemId" value={item.id} />
            <input type="hidden" name="action" value="save" />
            <input type="hidden" name="returnPillars" value={selectedPillarParam} />
            <input type="hidden" name="returnView" value="saved" />
            <button className="text-button" disabled={isSaving} type="submit">
              {isSaving ? 'Saving' : 'Save'}
            </button>
          </form>
        ) : (
          <form action="/api/feedback" method="post">
            <input type="hidden" name="itemId" value={item.id} />
            <input type="hidden" name="action" value="unsave" />
            <input type="hidden" name="returnPillars" value={selectedPillarParam} />
            <input type="hidden" name="returnView" value="saved" />
            <button className="text-button" type="submit">
              Unsave
            </button>
          </form>
        )}
        {canSummarize ? (
          <button
            className="text-button"
            disabled={isSummarizing || summary !== null}
            onClick={() => {
              void summarizeArticle();
            }}
            type="button"
          >
            {isSummarizing ? 'Summarizing' : 'AI summary'}
          </button>
        ) : null}
        {canSummarize || summary !== null ? (
          <button
            className="text-button"
            disabled={isSharing || isSummarizing}
            onClick={() => {
              void shareArticle();
            }}
            type="button"
          >
            {isSharing ? 'Sharing' : 'Share'}
          </button>
        ) : null}
        <a className="text-button text-button--link" href={itemExportHref(item.id)}>
          Export
        </a>
        <form action="/api/feedback" method="post">
          <input type="hidden" name="itemId" value={item.id} />
          <input type="hidden" name="action" value="hide" />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <input type="hidden" name="returnView" value={mode} />
          <button className="text-button" type="submit">
            Hide
          </button>
        </form>
        {mode === 'feed' ? (
          <>
            <form action="/api/feedback" method="post">
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="action" value="more_like_this" />
              <input type="hidden" name="returnPillars" value={selectedPillarParam} />
              <input type="hidden" name="returnView" value="feed" />
              <button className="text-button" type="submit">
                <Icons8ButtonIcon path={ICONS8_THUMBS_UP_PATH} />
                More like this
              </button>
            </form>
            <form action="/api/feedback" method="post">
              <input type="hidden" name="itemId" value={item.id} />
              <input type="hidden" name="action" value="less_like_this" />
              <input type="hidden" name="returnPillars" value={selectedPillarParam} />
              <input type="hidden" name="returnView" value="feed" />
              <button className="text-button" type="submit">
                <Icons8ButtonIcon path={ICONS8_THUMBS_DOWN_PATH} />
                Less like this
              </button>
            </form>
          </>
        ) : null}
      </div>
    </article>
  );
}
