'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ITEM_SAVED_EVENT } from './dashboard-client-events';

type ContentView = 'feed' | 'saved';

type ContentViewTabsProps = {
  activeView: ContentView;
  feedHref: string;
  savedHref: string;
  savedCount: number;
};

export function ContentViewTabs({
  activeView,
  feedHref,
  savedHref,
  savedCount,
}: ContentViewTabsProps) {
  const [savedCountDelta, setSavedCountDelta] = useState(0);

  useEffect(() => {
    const handleItemSaved = () => setSavedCountDelta((currentCount) => currentCount + 1);
    window.addEventListener(ITEM_SAVED_EVENT, handleItemSaved);
    return () => window.removeEventListener(ITEM_SAVED_EVENT, handleItemSaved);
  }, []);

  const visibleSavedCount = savedCount + savedCountDelta;

  return (
    <nav className="feed-tabs" aria-label="Content views">
      <Link
        aria-current={activeView === 'feed' ? 'page' : undefined}
        className={activeView === 'feed' ? 'feed-tab feed-tab--active' : 'feed-tab'}
        href={feedHref}
      >
        Curated Feed
      </Link>
      <Link
        aria-current={activeView === 'saved' ? 'page' : undefined}
        className={activeView === 'saved' ? 'feed-tab feed-tab--active' : 'feed-tab'}
        href={savedHref}
      >
        Saved For Later
        <span className="feed-tab__count">{visibleSavedCount}</span>
      </Link>
    </nav>
  );
}
