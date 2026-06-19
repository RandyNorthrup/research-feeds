/**
 * Top-level groupings used to organize research disciplines in the UI. Order
 * here is the canonical display order.
 */
export const PILLAR_CATEGORIES = [
  'Scientific Foundations',
  'Life Sciences',
  'Medicine & Public Health',
  'Engineering & Applied Science',
  'Chemistry & Materials',
  'Environment & Earth Systems',
] as const;

type PillarCategory = (typeof PILLAR_CATEGORIES)[number];

/**
 * A research discipline the curation engine can pull official publications for.
 *
 * `keywords` drives no-AI classification in the ingestion engine: when a source
 * feed spans multiple disciplines, items are tagged to a pillar by keyword match
 * rather than by calling a model.
 */
export interface Pillar {
  /** Stable, URL-safe identifier. Never reused or renamed. */
  readonly slug: string;
  /** Human-readable display name. */
  readonly name: string;
  /** Category this discipline belongs to. */
  readonly category: PillarCategory;
  /** One-line description of what publication content this discipline curates. */
  readonly description: string;
  /** Lower-cased terms used for keyword-based tagging (non-empty). */
  readonly keywords: readonly string[];
}

/** Stable pillar identifier. */
export type PillarSlug = Pillar['slug'];

/** A category paired with its pillars, in canonical order. */
export interface PillarGroup {
  readonly category: PillarCategory;
  readonly pillars: readonly Pillar[];
}
