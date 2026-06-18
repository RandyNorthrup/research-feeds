/**
 * Top-level groupings used to organize pillars in the UI. Order here is the
 * canonical display order.
 */
export const PILLAR_CATEGORIES = [
  'Technology',
  'Software & Engineering',
  'Business & Industry',
  'Science',
  'Health & Wellness',
  'Personal Growth',
  'Finance & Markets',
  'Society & Culture',
  'Creative & Media',
  'Lifestyle',
] as const;

type PillarCategory = (typeof PILLAR_CATEGORIES)[number];

/**
 * A topic "pillar" the curation engine can pull content for.
 *
 * `keywords` drives no-AI classification in the ingestion engine (Milestone 2):
 * when a source feed spans multiple topics, items are tagged to a pillar by
 * keyword match rather than by calling a model.
 */
export interface Pillar {
  /** Stable, URL-safe identifier. Never reused or renamed. */
  readonly slug: string;
  /** Human-readable display name. */
  readonly name: string;
  /** Category this pillar belongs to. */
  readonly category: PillarCategory;
  /** One-line description of what content this pillar curates. */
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
