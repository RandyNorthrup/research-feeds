'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

import type { FeedFilters } from '@/lib/dashboard/data';

const EMPTY_PILLARS_PARAM = 'none';
const MAX_SEARCH_KEYWORDS = 12;
const MAX_SEARCH_KEYWORD_LENGTH = 48;

type FeedFilterControlsProps = {
  filters: FeedFilters;
  pageSizeOptions: readonly number[];
  selectedPillars: readonly string[];
  totalItems: number;
  view: 'feed' | 'saved';
};

function normalizeKeyword(value: string): string {
  return value.trim().replace(/\s+/g, ' ').slice(0, MAX_SEARCH_KEYWORD_LENGTH).toLowerCase();
}

function feedHrefWithFilters(
  selectedPillars: readonly string[],
  currentFilters: FeedFilters,
  overrides: Partial<FeedFilters>,
  view: 'feed' | 'saved',
): string {
  const nextFilters = {
    page: overrides.page ?? currentFilters.page,
    pageSize: overrides.pageSize ?? currentFilters.pageSize,
    searchKeywords: overrides.searchKeywords ?? currentFilters.searchKeywords,
  };
  const params = new URLSearchParams();
  params.set(
    'pillars',
    selectedPillars.length === 0 ? EMPTY_PILLARS_PARAM : selectedPillars.join(','),
  );
  params.set('limit', String(nextFilters.pageSize));
  if (nextFilters.page > 1) {
    params.set('page', String(nextFilters.page));
  }
  if (nextFilters.searchKeywords.length > 0) {
    params.set('keywords', nextFilters.searchKeywords.join(','));
  }
  if (view === 'saved') {
    params.set('view', view);
  }

  return `/?${params.toString()}`;
}

export function FeedFilterControls({
  filters,
  pageSizeOptions,
  selectedPillars,
  totalItems,
  view,
}: FeedFilterControlsProps) {
  const router = useRouter();
  const [draftKeyword, setDraftKeyword] = useState('');

  const hasKeywords = filters.searchKeywords.length > 0;
  const keywordInputId = `${view}FeedKeyword`;
  const pageSizeSelectId = `${view}FeedPageSize`;
  const totalLabel = view === 'saved' ? 'Total saved' : 'Total feeds';

  function goToFilters(overrides: Partial<FeedFilters>) {
    router.push(feedHrefWithFilters(selectedPillars, filters, overrides, view));
  }

  function addKeyword() {
    const keyword = normalizeKeyword(draftKeyword);
    if (keyword.length === 0 || filters.searchKeywords.includes(keyword)) {
      setDraftKeyword('');
      return;
    }

    goToFilters({
      page: 1,
      searchKeywords: [...filters.searchKeywords, keyword].slice(0, MAX_SEARCH_KEYWORDS),
    });
    setDraftKeyword('');
  }

  return (
    <div className="feed-controls" aria-label="Feed filters">
      <form
        className="feed-controls__search"
        onSubmit={(event) => {
          event.preventDefault();
          addKeyword();
        }}
      >
        <label htmlFor={keywordInputId}>Search keyword</label>
        <div className="keyword-entry">
          <input
            autoComplete="off"
            id={keywordInputId}
            name="keyword"
            onChange={(event) => setDraftKeyword(event.currentTarget.value)}
            placeholder="keyword"
            value={draftKeyword}
          />
          {hasKeywords ? (
            <div className="keyword-entry__chips" aria-label="Search keywords">
              {filters.searchKeywords.map((keyword) => {
                const nextKeywords = filters.searchKeywords.filter(
                  (candidate) => candidate !== keyword,
                );
                return (
                  <button
                    aria-label={`Remove ${keyword} keyword`}
                    className="keyword-chip"
                    key={keyword}
                    onClick={() => goToFilters({ page: 1, searchKeywords: nextKeywords })}
                    type="button"
                  >
                    <span>{keyword}</span>
                    <span aria-hidden="true">x</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
        <div className="feed-controls__actions">
          <button className="text-button" type="submit">
            Add keyword
          </button>
        </div>
        <div className="feed-controls__filter-row">
          <div className="feed-controls__limit">
            <label htmlFor={pageSizeSelectId}>Items per page</label>
            <select
              defaultValue={filters.pageSize}
              id={pageSizeSelectId}
              name="limit"
              onChange={(event) => {
                goToFilters({ page: 1, pageSize: Number(event.currentTarget.value) });
              }}
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <span className="feed-controls__total">
              {totalLabel}: {totalItems}
            </span>
          </div>
          <div className="feed-controls__filter-actions">
            <button
              className="text-button feed-controls__clear"
              disabled={!hasKeywords}
              onClick={() => goToFilters({ page: 1, searchKeywords: [] })}
              type="button"
            >
              Clear keywords
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
