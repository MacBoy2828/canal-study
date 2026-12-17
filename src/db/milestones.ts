import type { SQLiteDatabase } from 'expo-sqlite';

import { getStudyDays } from '@/src/db/progress';
import type { DayKey } from '@/src/study/days';
import { newMilestones, type Milestone, type MilestoneStats } from '@/src/study/milestones';
import { computeStreak } from '@/src/study/streak';

/** Ids of milestones already shown, with when. */
export async function getAchievedMilestones(db: SQLiteDatabase): Promise<Map<string, number>> {
  const rows = await db.getAllAsync<{ id: string; achieved_at: number }>(
    `SELECT id, achieved_at FROM milestones`
  );
  return new Map(rows.map((row) => [row.id, row.achieved_at]));
}

export async function getMilestoneStats(
  db: SQLiteDatabase,
  today: DayKey,
  todayAnswered: number,
  dailyGoal: number
): Promise<MilestoneStats> {
  const row = await db.getFirstAsync<{ answers: number | null; archived: number | null }>(
    `SELECT SUM(times_shown) AS answers,
            SUM(CASE WHEN status = 'archived' THEN 1 ELSE 0 END) AS archived
       FROM cards`
  );
  const streak = computeStreak(await getStudyDays(db), today);
  return {
    answers: row?.answers ?? 0,
    archived: row?.archived ?? 0,
    bestStreak: streak.best,
    goalReached: todayAnswered >= dailyGoal,
  };
}

/** Records newly earned milestones and returns them (empty if none). */
export async function claimNewMilestones(
  db: SQLiteDatabase,
  stats: MilestoneStats,
  now = Date.now()
): Promise<Milestone[]> {
  const achieved = await getAchievedMilestones(db);
  const fresh = newMilestones(stats, new Set(achieved.keys()));
  for (const milestone of fresh) {
    await db.runAsync(
      `INSERT OR IGNORE INTO milestones (id, achieved_at) VALUES (?, ?)`,
      milestone.id,
      now
    );
  }
  return fresh;
}
