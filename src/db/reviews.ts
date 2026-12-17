import type { SQLiteDatabase } from 'expo-sqlite';

import type { StudyMode } from '@/src/db/types';
import { dayKey } from '@/src/study/days';
import type { StudyFormat } from '@/src/study/studyFormat';

/** Time on one card counts up to this; longer means you were away. */
export const MAX_REVIEW_DURATION_MS = 60_000;

export type ReviewInput = {
  /** Flashcard, multiple choice or typed. */
  mode: StudyFormat;
  /** Which side was asked. */
  direction: StudyMode;
  /** Time from showing the card to the answer. */
  durationMs: number;
};

export type ReviewRecord = ReviewInput & {
  cardId: string;
  deckId: string;
  correct: boolean;
  /** This answer moved the card to the Archive. */
  archived: boolean;
  at: Date;
};

export function clampDuration(ms: number): number {
  if (!Number.isFinite(ms) || ms < 0) return 0;
  return Math.min(Math.round(ms), MAX_REVIEW_DURATION_MS);
}

export async function insertReview(db: SQLiteDatabase, review: ReviewRecord): Promise<void> {
  await db.runAsync(
    `INSERT INTO reviews
       (card_id, deck_id, reviewed_at, day, correct, mode, direction, duration_ms, archived)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    review.cardId,
    review.deckId,
    review.at.getTime(),
    dayKey(review.at),
    review.correct ? 1 : 0,
    review.mode,
    review.direction,
    clampDuration(review.durationMs),
    review.archived ? 1 : 0
  );
}
