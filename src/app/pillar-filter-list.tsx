'use client';

import { useRouter } from 'next/navigation';

type ContentView = 'feed' | 'saved' | 'settings' | 'status';

type PillarFilterGroup = {
  category: string;
  pillars: readonly {
    name: string;
    slug: string;
  }[];
};

type PillarFilterListProps = {
  activeView: ContentView;
  feedKeywords: readonly string[];
  feedLimit: number;
  groups: readonly PillarFilterGroup[];
  selectedPillars: readonly string[];
};

const EMPTY_PILLARS_PARAM = 'none';

function hrefForPillars(
  nextPillars: readonly string[],
  activeView: ContentView,
  feedLimit: number,
  feedKeywords: readonly string[],
): string {
  const params = new URLSearchParams();
  params.set('pillars', nextPillars.length === 0 ? EMPTY_PILLARS_PARAM : nextPillars.join(','));
  if (activeView !== 'feed') {
    params.set('view', activeView);
  }
  if (activeView === 'feed' || activeView === 'saved') {
    params.set('limit', String(feedLimit));
    if (feedKeywords.length > 0) {
      params.set('keywords', feedKeywords.join(','));
    }
  }

  const query = params.toString();
  return query.length === 0 ? '/' : `/?${query}`;
}

function nextPillarSelection(
  slug: string,
  isChecked: boolean,
  selectedPillars: readonly string[],
): readonly string[] {
  const nextSelection = new Set(selectedPillars);
  if (isChecked) {
    nextSelection.add(slug);
  } else {
    nextSelection.delete(slug);
  }

  return Array.from(nextSelection);
}

function selectedPillarsFromLocation(fallback: readonly string[]): readonly string[] {
  const rawPillars = new URLSearchParams(window.location.search).get('pillars');
  if (rawPillars === null) {
    return fallback;
  }

  if (rawPillars === EMPTY_PILLARS_PARAM || rawPillars.length === 0) {
    return [];
  }

  return rawPillars.split(',').filter((slug) => slug.length > 0);
}

export function PillarFilterList({
  activeView,
  feedKeywords,
  feedLimit,
  groups,
  selectedPillars,
}: PillarFilterListProps) {
  const router = useRouter();
  const selected = new Set(selectedPillars);

  return (
    <div className="pillar-links">
      {groups.map((group) => {
        const hasSelectedPillar = group.pillars.some((pillar) => selected.has(pillar.slug));
        return (
          <details key={group.category} className="pillar-group" open={hasSelectedPillar}>
            <summary className="pillar-group__summary">{group.category}</summary>
            <div className="pillar-group__items">
              {group.pillars.map((pillar) => {
                const isSelected = selected.has(pillar.slug);
                return (
                  <label
                    key={pillar.slug}
                    className={
                      isSelected ? 'pill-checkbox pill-checkbox--selected' : 'pill-checkbox'
                    }
                  >
                    <input
                      key={`${pillar.slug}:${String(isSelected)}`}
                      defaultChecked={isSelected}
                      onChange={(event) => {
                        const isChecked = event.currentTarget.checked;
                        const nextPillars = nextPillarSelection(
                          pillar.slug,
                          isChecked,
                          selectedPillarsFromLocation(selectedPillars),
                        );
                        router.push(
                          hrefForPillars(nextPillars, activeView, feedLimit, feedKeywords),
                        );
                      }}
                      type="checkbox"
                    />
                    <span>{pillar.name}</span>
                  </label>
                );
              })}
            </div>
          </details>
        );
      })}
    </div>
  );
}
