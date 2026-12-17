import { addDays, type DayKey } from './days';

export type Streak = {
  /** Days in a row up to today (or up to yesterday, if today is still open). */
  current: number;
  /** The longest run so far, including the current one. */
  best: number;
  studiedToday: boolean;
};

/**
 * Streak from the days you studied (any answer counts). Missing today does
 * not break the streak yet: the day is not over.
 */
export function computeStreak(studyDays: Iterable<DayKey>, today: DayKey): Streak {
  const days = new Set(studyDays);
  const sorted = [...days].filter((d) => d <= today).sort();
  const studiedToday = days.has(today);

  let best = 0;
  let run = 0;
  let previous: DayKey | null = null;
  for (const day of sorted) {
    run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }

  let current = 0;
  let cursor = studiedToday ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }

  return { current, best: Math.max(best, current), studiedToday };
}
