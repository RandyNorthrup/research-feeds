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
    aiSummary: string | null;
    keyPoints: readonly string[];
    contentIdeas: readonly string[];
    whyShown: string | null;
    confidence: number | null;
    riskFlags: readonly string[];
  };
  selectedPillarParam: string;
};

export function FeedItemCard({ item, selectedPillarParam }: FeedItemCardProps) {
  const [isHidden, setIsHidden] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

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
      <p>{item.aiSummary ?? item.excerpt}</p>
      {item.whyShown === null ? null : <p className="why">Why shown: {item.whyShown}</p>}
      {item.keyPoints.length === 0 ? null : (
        <ul className="compact-list" aria-label="AI key points">
          {item.keyPoints.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      )}
      {item.contentIdeas.length === 0 ? null : (
        <div className="idea-box">
          <strong>Content ideas</strong>
          <ul className="compact-list">
            {item.contentIdeas.map((idea) => (
              <li key={idea}>{idea}</li>
            ))}
          </ul>
        </div>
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
        {item.riskFlags.slice(0, 2).map((flag) => (
          <span key={`risk-${flag}`} className="keyword keyword--warning">
            risk: {flag}
          </span>
        ))}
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
