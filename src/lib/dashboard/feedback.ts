import crypto from 'node:crypto';

import { getDb } from '@/lib/db/client';
import { ownerFeedback } from '@/lib/db/schema';

const FEEDBACK_ACTIONS = ['save', 'hide', 'more_like_this', 'less_like_this'] as const;

export type FeedbackAction = (typeof FEEDBACK_ACTIONS)[number];

export function isFeedbackAction(value: string): value is FeedbackAction {
  return FEEDBACK_ACTIONS.includes(value as FeedbackAction);
}

export function recordFeedback(itemId: string, action: FeedbackAction): void {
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
