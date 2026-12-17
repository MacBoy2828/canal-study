import type { SQLiteDatabase } from 'expo-sqlite';

import type { DayKey } from '@/src/study/days';
import type { DayTotals } from '@/src/study/progress';

/** Answers per day from `fromDay` on (all pairs). */
export async function getDayTotals(db: SQLiteDatabase, fromDay: DayKey): Promise<DayTotals[]> {
  const rows = await db.getAllAsync<{
    day: string;
    answered: number;
    correct: number;
    duration_ms: number;
    archived: number;
  }>(
    `SELECT day,
            COUNT(*) AS answered,
            SUM(correct) AS correct,
            SUM(duration_ms) AS duration_ms,
            SUM(archived) AS archived
       FROM reviews
      WHERE day >= ?
      GROUP BY day
      ORDER BY day`,
    fromDay
  );
  return rows.map((row) => ({
    day: row.day,
    answered: row.answered,
    correct: row.correct ?? 0,
    durationMs: row.duration_ms ?? 0,
    archived: row.archived ?? 0,
  }));
}

/** Every day with at least one answer, oldest first. */
export async function getStudyDays(db: SQLiteDatabase): Promise<DayKey[]> {
  const rows = await db.getAllAsync<{ day: string }>(
    `SELECT DISTINCT day FROM reviews ORDER BY day`
  );
  return rows.map((row) => row.day);
}
