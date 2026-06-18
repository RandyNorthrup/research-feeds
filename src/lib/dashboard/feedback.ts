import crypto from 'node:crypto';

import { and, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { ownerFeedback } from '@/lib/db/schema';

const PERSISTED_FEEDBACK_ACTIONS = ['save', 'hide', 'more_like_this', 'less_like_this'] as const;
const FEEDBACK_ACTIONS = [...PERSISTED_FEEDBACK_ACTIONS, 'unsave'] as const;

export type FeedbackAction = (typeof FEEDBACK_ACTIONS)[number];
type PersistedFeedbackAction = (typeof PERSISTED_FEEDBACK_ACTIONS)[number];

export function isFeedbackAction(value: string): value is FeedbackAction {
  return FEEDBACK_ACTIONS.includes(value as FeedbackAction);
}

export function recordFeedback(itemId: string, action: PersistedFeedbackAction): void {
  getDb()
    .insert(ownerFeedback)
    .values({
      id: crypto.randomUUID(),
      itemId,
      action,
      createdAt: new Date().toISOString(),
    })
    .run();
}

export function clearSavedFeedback(itemId: string): void {
  getDb()
    .delete(ownerFeedback)
    .where(and(eq(ownerFeedback.itemId, itemId), eq(ownerFeedback.action, 'save')))
    .run();
}
