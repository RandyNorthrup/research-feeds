import { APP_DESCRIPTION, APP_NAME, APP_VERSION } from '@/lib/constants';
import { groupPillarsByCategory, PILLARS } from '@/lib/pillars/catalog';
import type { PillarCategory } from '@/lib/pillars/types';

/** How many keyword tags to surface per pillar card. */
const KEYWORDS_SHOWN = 3;

function categoryHeadingId(category: PillarCategory): string {
  return `category-${category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
}

export default function HomePage() {
  const groups = groupPillarsByCategory();

  return (
    <main className="page">
      <header className="page__header">
        <h1 className="page__title">{APP_NAME}</h1>
        <p className="page__tagline">{APP_DESCRIPTION}</p>
        <p className="page__meta">
          <span className="badge">v{APP_VERSION}</span>
          <span className="badge">{PILLARS.length} pillars</span>
          <span className="badge">{groups.length} categories</span>
          <a className="badge badge--link" href="/api/health">
            health check
          </a>
        </p>
      </header>

      <div className="catalog">
        {groups.map((group) => {
          const headingId = categoryHeadingId(group.category);
          return (
            <section key={group.category} className="catalog__group" aria-labelledby={headingId}>
              <h2 id={headingId} className="catalog__category">
                {group.category}
              </h2>
              <ul className="pillar-grid">
                {group.pillars.map((pillar) => (
                  <li key={pillar.slug} className="pillar-card">
                    <h3 className="pillar-card__name">{pillar.name}</h3>
                    <p className="pillar-card__desc">{pillar.description}</p>
                    <ul className="pillar-card__keywords" aria-label={`${pillar.name} keywords`}>
                      {pillar.keywords.slice(0, KEYWORDS_SHOWN).map((keyword) => (
                        <li key={keyword} className="keyword">
                          {keyword}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <footer className="page__footer">
        <p>
          Catalog preview. Curation feeds (RSS + Bluesky) and the dashboard arrive in later
          milestones — see PLAN.md.
        </p>
      </footer>
    </main>
  );
}
