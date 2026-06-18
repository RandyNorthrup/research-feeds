'use client';

import { useState, type FormEvent } from 'react';

import { ITEM_SAVED_EVENT } from './dashboard-client-events';

type FeedItemCardProps = {
  item: {
    id: string;
    title: string;
    url: string;
    sourceName: string;
    excerpt: string;
    pillarSlugs: readonly string[];
    deterministicScore: number;
    aiScore: number | null;
    whyShown: string | null;
    confidence: number | null;
    articleSummary: {
      tldr: string;
      generatedAt: string;
    } | null;
  };
  canSummarize: boolean;
  selectedPillarParam: string;
};

type SummaryResponse = {
  summary?: {
    tldr: string;
    generatedAt: string;
    exportUrl: string;
  };
  error?: string;
};

function summaryExportUrl(itemId: string): string {
  return `/api/ai/summarize/export?itemId=${encodeURIComponent(itemId)}`;
}

export function FeedItemCard({ canSummarize, item, selectedPillarParam }: FeedItemCardProps) {
  const [isHidden, setIsHidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSummarizing, setIsSummarizing] = useState(false);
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
    const formData = new FormData();
    formData.set('itemId', item.id);
    const response = await fetch('/api/ai/summarize', {
      method: 'POST',
      body: formData,
      headers: { accept: 'application/json' },
    });
    const body = (await response.json()) as SummaryResponse;
    setIsSummarizing(false);

    if (!response.ok || body.summary === undefined) {
      setSummaryError(body.error ?? 'Article summary failed.');
      return;
    }

    setSummary({
      tldr: body.summary.tldr,
      generatedAt: body.summary.generatedAt,
    });
  }

  if (isHidden) {
    return null;
  }

  return (
    <article className="item-card">
      <div className="item-card__header">
        <p className="item-card__source">{item.sourceName}</p>
        <p className="item-card__score">
          {item.aiScore === null ? `score ${item.deterministicScore}` : `AI ${item.aiScore}`}
        </p>
      </div>
      <h3>
        <a href={item.url} rel="noreferrer" target="_blank">
          {item.title}
        </a>
      </h3>
      <p>{item.excerpt}</p>
      {item.whyShown === null ? null : <p className="why">Why shown: {item.whyShown}</p>}
      {summary === null ? null : (
        <div className="summary-box" aria-label="AI summary">
          <strong>TLDR</strong>
          <p>{summary.tldr}</p>
          <a href={summaryExportUrl(item.id)} rel="noreferrer" target="_blank">
            Export HTML
          </a>
        </div>
      )}
      {summaryError === null ? null : (
        <p className="summary-error" role="alert">
          {summaryError}
        </p>
      )}
      <p className="item-card__tags">
        {item.pillarSlugs.slice(0, 4).map((slug) => (
          <span key={slug} className="keyword">
            {slug}
          </span>
        ))}
        {item.confidence === null ? null : (
          <span className="keyword">confidence {item.confidence}</span>
        )}
      </p>
      <div className="feedback-row">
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
        {canSummarize ? (
          <button
            className="text-button"
            disabled={isSummarizing}
            onClick={() => {
              void summarizeArticle();
            }}
            type="button"
          >
            {isSummarizing ? 'Summarizing' : 'AI summary'}
          </button>
        ) : null}
        <form action="/api/feedback" method="post">
          <input type="hidden" name="itemId" value={item.id} />
          <input type="hidden" name="action" value="hide" />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <input type="hidden" name="returnView" value="feed" />
          <button className="text-button" type="submit">
            Hide
          </button>
        </form>
        <form action="/api/feedback" method="post">
          <input type="hidden" name="itemId" value={item.id} />
          <input type="hidden" name="action" value="more_like_this" />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <input type="hidden" name="returnView" value="feed" />
          <button className="text-button" type="submit">
            More like this
          </button>
        </form>
        <form action="/api/feedback" method="post">
          <input type="hidden" name="itemId" value={item.id} />
          <input type="hidden" name="action" value="less_like_this" />
          <input type="hidden" name="returnPillars" value={selectedPillarParam} />
          <input type="hidden" name="returnView" value="feed" />
          <button className="text-button" type="submit">
            Less like this
          </button>
        </form>
      </div>
    </article>
  );
}
