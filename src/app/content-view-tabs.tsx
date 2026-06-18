'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { ITEM_SAVED_EVENT } from './dashboard-client-events';

type ContentView = 'feed' | 'saved' | 'settings' | 'status';

type ContentViewTabsProps = {
  activeView: ContentView;
  feedHref: string;
  savedHref: string;
  settingsHref: string;
  statusHref: string;
  savedCount: number;
};

export function ContentViewTabs({
  activeView,
  feedHref,
  savedHref,
  settingsHref,
  statusHref,
  savedCount,
}: ContentViewTabsProps) {
  const [optimisticSavedCount, setOptimisticSavedCount] = useState({
    baseCount: savedCount,
    delta: 0,
  });

  useEffect(() => {
    const handleItemSaved = () =>
      setOptimisticSavedCount((currentCount) => ({
        baseCount: savedCount,
        delta: currentCount.baseCount === savedCount ? currentCount.delta + 1 : 1,
      }));
    window.addEventListener(ITEM_SAVED_EVENT, handleItemSaved);
    return () => window.removeEventListener(ITEM_SAVED_EVENT, handleItemSaved);
  }, [savedCount]);

  const visibleSavedCount =
    optimisticSavedCount.baseCount === savedCount
      ? savedCount + optimisticSavedCount.delta
      : savedCount;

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
      <Link
        aria-current={activeView === 'settings' ? 'page' : undefined}
        className={activeView === 'settings' ? 'feed-tab feed-tab--active' : 'feed-tab'}
        href={settingsHref}
      >
        Settings
      </Link>
      <Link
        aria-current={activeView === 'status' ? 'page' : undefined}
        className={activeView === 'status' ? 'feed-tab feed-tab--active' : 'feed-tab'}
        href={statusHref}
      >
        Status
      </Link>
    </nav>
  );
}
