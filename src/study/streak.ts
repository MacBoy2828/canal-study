import { addDays, weekStart, type DayKey } from './days';

/** Missed days that can be covered per week (Monday to Sunday). */
export const FREEZES_PER_WEEK = 1;

export type Streak = {
  /** Study days in a row up to today (or up to yesterday, if today is still open). */
  current: number;
  /** The longest run so far, including the current one. */
  best: number;
  studiedToday: boolean;
  /** Missed days a freeze covered, oldest first (all runs). */
  frozenDays: DayKey[];
  /** Freezes still free this week. */
  freezesLeftThisWeek: number;
};

/**
 * Streak from the days you studied (any answer counts). Missing today does
 * not break the streak yet: the day is not over.
 *
 * A freeze covers one missed day between study days (or yesterday, while
 * today is still open), at most `freezesPerWeek` per week. Two missed days
 * in a row end the streak. Frozen days keep the streak but do not add to it.
 */
export function computeStreak(
  studyDays: Iterable<DayKey>,
  today: DayKey,
  freezesPerWeek = FREEZES_PER_WEEK
): Streak {
  const days = new Set([...studyDays].filter((d) => d <= today));
  const studiedToday = days.has(today);
  const sorted = [...days].sort();
  const usedByWeek = new Map<DayKey, number>();
  const frozenDays: DayKey[] = [];

  let run = 0;
  let best = 0;
  if (sorted.length > 0) {
    for (let day = sorted[0]; day <= today; day = addDays(day, 1)) {
      if (days.has(day)) {
        run += 1;
        best = Math.max(best, run);
        continue;
      }
      if (day === today) break; // still open
      const next = addDays(day, 1);
      const gapOfOne = days.has(next) || next === today;
      const week = weekStart(day);
      const used = usedByWeek.get(week) ?? 0;
      if (run > 0 && gapOfOne && used < freezesPerWeek) {
        usedByWeek.set(week, used + 1);
        frozenDays.push(day);
      } else {
        run = 0;
      }
    }
  }

  return {
    current: run,
    best,
    studiedToday,
    frozenDays,
    freezesLeftThisWeek: Math.max(0, freezesPerWeek - (usedByWeek.get(weekStart(today)) ?? 0)),
  };
}
