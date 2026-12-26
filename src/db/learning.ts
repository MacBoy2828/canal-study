import type { SQLiteDatabase } from 'expo-sqlite';

import {
  applyAnswer,
  cardsToJoin,
  chooseNextCard,
  freshProgress,
  queueCounts,
  type CardProgress,
  type QueueCounts,
  type QueueState,
} from '@/src/study/learningQueue';

import { listCards } from './cards';
import type { Flashcard } from './types';

type ProgressRow = {
  card_id: string;
  stage: 'learning' | 'learned';
  streak: number;
  due_step: number | null;
  level: number;
  due_at: number | null;
};

function mapProgress(row: ProgressRow): CardProgress {
  return {
    cardId: row.card_id,
    stage: row.stage === 'learned' ? 'learned' : 'learning',
    streak: row.streak,
    dueStep: row.due_step,
    level: row.level,
    dueAt: row.due_at,
  };
}

export async function getDeckStep(
  db: SQLiteDatabase,
  deckId: string
): Promise<{ step: number; lastCardId: string | null }> {
  const row = await db.getFirstAsync<{ study_step: number | null; last_card_id: string | null }>(
    `SELECT study_step, last_card_id FROM decks WHERE id = ?`,
    deckId
  );
  return { step: row?.study_step ?? 0, lastCardId: row?.last_card_id ?? null };
}

export async function getProgressMap(
  db: SQLiteDatabase,
  deckId: string
): Promise<Map<string, CardProgress>> {
  const rows = await db.getAllAsync<ProgressRow>(
    `SELECT card_id, stage, streak, due_step, level, due_at FROM card_progress WHERE deck_id = ?`,
    deckId
  );
  return new Map(rows.map((row) => [row.card_id, mapProgress(row)]));
}

export async function saveProgress(
  db: SQLiteDatabase,
  deckId: string,
  p: CardProgress,
  now = Date.now()
): Promise<void> {
  await db.runAsync(
    `INSERT INTO card_progress (card_id, deck_id, stage, streak, due_step, level, due_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(card_id) DO UPDATE SET
       deck_id = excluded.deck_id, stage = excluded.stage, streak = excluded.streak,
       due_step = excluded.due_step, level = excluded.level, due_at = excluded.due_at,
       updated_at = excluded.updated_at`,
    p.cardId,
    deckId,
    p.stage,
    p.streak,
    p.dueStep,
    p.level,
    p.dueAt,
    now
  );
}

export type QueueSnapshot = {
  cards: Flashcard[];
  state: QueueState;
  counts: QueueCounts;
};

/**
 * The pair's active cards and learning state, after filling the group up
 * to its size (new members are saved, so the group survives a restart).
 */
export async function loadQueue(
  db: SQLiteDatabase,
  deckId: string,
  percent: number,
  now = Date.now()
): Promise<QueueSnapshot> {
  const cards = await listCards(db, deckId, 'active');
  const progress = await getProgressMap(db, deckId);
  const joining = cardsToJoin(cards, progress, percent);
  if (joining.length > 0) {
    await db.withTransactionAsync(async () => {
      for (const card of joining) {
        const p = freshProgress(card.id);
        await saveProgress(db, deckId, p, now);
        progress.set(card.id, p);
      }
    });
  }
  const { step, lastCardId } = await getDeckStep(db, deckId);
  const state: QueueState = { step, lastCardId, progress };
  return { cards, state, counts: queueCounts(cards, progress, now) };
}

/** The card to ask next from a loaded queue (null only without cards). */
export function pickFromQueue(snapshot: QueueSnapshot, now = Date.now()): Flashcard | null {
  const id = chooseNextCard(snapshot.cards, snapshot.state, now);
  return id ? snapshot.cards.find((card) => card.id === id) ?? null : null;
}

/**
 * Updates the learning state for one answer. Call inside the transaction
 * that saves the answer.
 */
export async function recordLearningAnswer(
  db: SQLiteDatabase,
  deckId: string,
  cardId: string,
  correct: boolean,
  now: number,
  random: () => number = Math.random
): Promise<CardProgress> {
  const { step } = await getDeckStep(db, deckId);
  const row = await db.getFirstAsync<ProgressRow>(
    `SELECT card_id, stage, streak, due_step, level, due_at FROM card_progress WHERE card_id = ?`,
    cardId
  );
  const next = applyAnswer(row ? mapProgress(row) : undefined, cardId, correct, step, now, random);
  await saveProgress(db, deckId, next, now);
  await db.runAsync(
    `UPDATE decks SET study_step = ?, last_card_id = ? WHERE id = ?`,
    step + 1,
    cardId,
    deckId
  );
  return next;
}
