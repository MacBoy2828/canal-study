import type { SQLiteDatabase } from 'expo-sqlite';

import { recordLearningAnswer } from './learning';
import { insertReview, type ReviewInput } from './reviews';
import type { Flashcard, NewFlashcard } from './types';

type CardRow = {
  id: string;
  deck_id: string;
  source_text: string;
  destination_text: string;
  example_text?: string | null;
  times_shown: number;
  times_correct: number;
  status: 'active' | 'archived';
  created_at: number;
  updated_at: number;
};

function normalizeExample(value?: string | null): string {
  return value?.trim() ?? '';
}

function mapRow(row: CardRow): Flashcard {
  return {
    id: row.id,
    deckId: row.deck_id,
    sourceText: row.source_text,
    destinationText: row.destination_text,
    exampleText: normalizeExample(row.example_text),
    timesShown: row.times_shown,
    timesCorrect: row.times_correct,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function createCardId(): string {
  return `card_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
}

export async function listCards(
  db: SQLiteDatabase,
  deckId: string,
  status: 'active' | 'archived'
): Promise<Flashcard[]> {
  const rows = await db.getAllAsync<CardRow>(
    `SELECT * FROM cards WHERE deck_id = ? AND status = ? ORDER BY updated_at DESC`,
    deckId,
    status
  );
  return rows.map(mapRow);
}

export async function getCardById(
  db: SQLiteDatabase,
  id: string
): Promise<Flashcard | null> {
  const row = await db.getFirstAsync<CardRow>(
    `SELECT * FROM cards WHERE id = ?`,
    id
  );
  return row ? mapRow(row) : null;
}

export async function createCard(
  db: SQLiteDatabase,
  deckId: string,
  input: NewFlashcard
): Promise<Flashcard> {
  const now = Date.now();
  const card: Flashcard = {
    id: createCardId(),
    deckId,
    sourceText: input.sourceText.trim(),
    destinationText: input.destinationText.trim(),
    exampleText: normalizeExample(input.exampleText),
    timesShown: 0,
    timesCorrect: 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };

  await db.runAsync(
    `INSERT INTO cards (
      id, deck_id, source_text, destination_text, example_text,
      times_shown, times_correct, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    card.id,
    card.deckId,
    card.sourceText,
    card.destinationText,
    card.exampleText,
    card.timesShown,
    card.timesCorrect,
    card.status,
    card.createdAt,
    card.updatedAt
  );

  await db.runAsync(
    `UPDATE decks SET updated_at = ? WHERE id = ?`,
    now,
    deckId
  );

  return card;
}

export async function updateCard(
  db: SQLiteDatabase,
  id: string,
  input: NewFlashcard
): Promise<void> {
  await db.runAsync(
    `UPDATE cards
     SET source_text = ?, destination_text = ?, example_text = ?, updated_at = ?
     WHERE id = ?`,
    input.sourceText.trim(),
    input.destinationText.trim(),
    normalizeExample(input.exampleText),
    Date.now(),
    id
  );
}

export async function deleteCard(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync(`DELETE FROM cards WHERE id = ?`, id);
  await db.runAsync(`DELETE FROM card_progress WHERE card_id = ?`, id);
}

/**
 * Records one answer: the card's counters, its place in the learning group
 * and, with `review`, the study history, all in one transaction.
 */
export async function gradeCard(
  db: SQLiteDatabase,
  id: string,
  correct: boolean,
  archiveAfterCorrect: number,
  review?: ReviewInput,
  now: Date = new Date()
): Promise<Flashcard | null> {
  const existing = await getCardById(db, id);
  if (!existing) return null;

  const timesShown = existing.timesShown + 1;
  const timesCorrect = existing.timesCorrect + (correct ? 1 : 0);
  // Archive only once the card has been answered correctly enough times;
  // cards you keep getting wrong stay in study.
  const status = timesCorrect >= archiveAfterCorrect ? 'archived' : existing.status;
  const updatedAt = now.getTime();

  const write = async () => {
    await db.runAsync(
      `UPDATE cards
       SET times_shown = ?, times_correct = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      timesShown,
      timesCorrect,
      status,
      updatedAt,
      id
    );
    await recordLearningAnswer(db, existing.deckId, id, correct, updatedAt);
    if (review) {
      await insertReview(db, {
        ...review,
        cardId: id,
        deckId: existing.deckId,
        correct,
        archived: existing.status === 'active' && status === 'archived',
        at: now,
      });
    }
  };

  await db.withTransactionAsync(write);

  return {
    ...existing,
    timesShown,
    timesCorrect,
    status,
    updatedAt,
  };
}

export async function restoreCard(
  db: SQLiteDatabase,
  id: string
): Promise<void> {
  await db.runAsync(
    `UPDATE cards
     SET status = 'active', times_shown = 0, times_correct = 0, updated_at = ?
     WHERE id = ?`,
    Date.now(),
    id
  );
  // Restored cards start over: they wait for a place in the learning group.
  await db.runAsync(`DELETE FROM card_progress WHERE card_id = ?`, id);
}

/**
 * Keep study/archive pools in sync with "archive after N correct answers"
 * (applies to all pairs):
 * - archived cards with fewer than N correct answers return to study
 * - active cards with at least N correct answers move to the archive
 */
export async function reconcileArchiveStatuses(
  db: SQLiteDatabase,
  archiveAfterCorrect: number
): Promise<void> {
  const clamped = Math.max(1, Math.min(100, Math.round(archiveAfterCorrect)));
  const now = Date.now();
  await db.runAsync(
    `UPDATE cards
     SET status = 'active', updated_at = ?
     WHERE status = 'archived' AND times_correct < ?`,
    now,
    clamped
  );
  await db.runAsync(
    `UPDATE cards
     SET status = 'archived', updated_at = ?
     WHERE status = 'active' AND times_correct >= ?`,
    now,
    clamped
  );
}
