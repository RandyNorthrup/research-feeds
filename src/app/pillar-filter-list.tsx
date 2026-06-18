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
  groups: readonly PillarFilterGroup[];
  selectedPillars: readonly string[];
};

function hrefForPillars(nextPillars: readonly string[], activeView: ContentView): string {
  const params = new URLSearchParams();
  if (nextPillars.length > 0) {
    params.set('pillars', nextPillars.join(','));
  }
  if (activeView !== 'feed') {
    params.set('view', activeView);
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
  return rawPillars === null || rawPillars.length === 0
    ? fallback
    : rawPillars.split(',').filter((slug) => slug.length > 0);
}

export function PillarFilterList({ activeView, groups, selectedPillars }: PillarFilterListProps) {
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
                        router.push(hrefForPillars(nextPillars, activeView));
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
