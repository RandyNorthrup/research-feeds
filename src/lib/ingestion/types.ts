import type { SourceKind } from '@/lib/sources/catalog';

export type FeedSource = {
  id: string;
  name: string;
  url: string;
  kind: SourceKind;
  pillarSlugs: readonly string[];
};

export type NormalizedItem = {
  sourceId: string;
  title: string;
  url: string;
  canonicalUrl: string;
  author: string | null;
  excerpt: string;
  publishedAt: string | null;
  pillarScores: readonly ItemPillarScore[];
};

export type ItemPillarScore = {
  pillarSlug: string;
  score: number;
};

export type SourceFetchResult = {
  sourceId: string;
  ok: boolean;
  itemCount: number;
  errorMessage: string | null;
};

export type IngestionSummary = {
  runId: string;
  status: 'success' | 'partial' | 'failed';
  sourcesAttempted: number;
  sourcesSucceeded: number;
  itemsFound: number;
  itemsInserted: number;
  errors: readonly string[];
};
