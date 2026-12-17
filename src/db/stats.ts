import type { SQLiteDatabase } from 'expo-sqlite';

/** Card counts and answers for one language pair. */
export type PairStats = {
  deckId: string;
  sourceLanguage: string;
  destinationLanguage: string;
  active: number;
  archived: number;
  /** Every answer given (each answer counts one showing). */
  answered: number;
  correct: number;
};

/** A card that is often answered wrong. */
export type HardCard = {
  id: string;
  sourceText: string;
  destinationText: string;
  timesShown: number;
  timesCorrect: number;
};

/** A card needs this many answers before it can count as "hard". */
export const HARD_CARD_MIN_ANSWERS = 2;
export const HARD_CARD_LIMIT = 10;

/** All pairs in the Settings order, including pairs without cards. */
export async function getPairStats(db: SQLiteDatabase): Promise<PairStats[]> {
  const rows = await db.getAllAsync<{
    id: string;
    source_language: string;
    destination_language: string;
    active: number | null;
    archived: number | null;
    answered: number | null;
    correct: number | null;
  }>(
    `SELECT d.id, d.source_language, d.destination_language,
            SUM(CASE WHEN c.status = 'active' THEN 1 ELSE 0 END) AS active,
            SUM(CASE WHEN c.status = 'archived' THEN 1 ELSE 0 END) AS archived,
            SUM(c.times_shown) AS answered,
            SUM(c.times_correct) AS correct
       FROM decks d
       LEFT JOIN cards c ON c.deck_id = d.id
      GROUP BY d.id
      ORDER BY d.updated_at DESC`
  );
  return rows.map((row) => ({
    deckId: row.id,
    sourceLanguage: row.source_language,
    destinationLanguage: row.destination_language,
    active: row.active ?? 0,
    archived: row.archived ?? 0,
    answered: row.answered ?? 0,
    correct: row.correct ?? 0,
  }));
}

/**
 * Cards still in Study that are most often answered wrong: lowest share
 * of correct answers first, then the most wrong answers.
 */
export async function getHardestCards(
  db: SQLiteDatabase,
  deckId: string,
  limit = HARD_CARD_LIMIT
): Promise<HardCard[]> {
  const rows = await db.getAllAsync<{
    id: string;
    source_text: string;
    destination_text: string;
    times_shown: number;
    times_correct: number;
  }>(
    `SELECT id, source_text, destination_text, times_shown, times_correct
       FROM cards
      WHERE deck_id = ? AND status = 'active'
        AND times_shown >= ? AND times_correct < times_shown
      ORDER BY (times_correct * 1.0) / times_shown ASC,
               (times_shown - times_correct) DESC,
               source_text COLLATE NOCASE ASC
      LIMIT ?`,
    deckId,
    HARD_CARD_MIN_ANSWERS,
    limit
  );
  return rows.map((row) => ({
    id: row.id,
    sourceText: row.source_text,
    destinationText: row.destination_text,
    timesShown: row.times_shown,
    timesCorrect: row.times_correct,
  }));
}

/** "73%", or null when nothing has been answered yet. */
export function accuracyLabel(correct: number, answered: number): string | null {
  if (answered <= 0) return null;
  return `${Math.round((Math.min(correct, answered) / answered) * 100)}%`;
}

/** Totals over every pair. */
export function totalStats(pairs: PairStats[]) {
  return pairs.reduce(
    (sum, p) => ({
      active: sum.active + p.active,
      archived: sum.archived + p.archived,
      answered: sum.answered + p.answered,
      correct: sum.correct + p.correct,
    }),
    { active: 0, archived: 0, answered: 0, correct: 0 }
  );
}
