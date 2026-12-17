/**
 * Calendar days as "YYYY-MM-DD" in the phone's local time. Study history
 * stores the day an answer was given, so streaks follow the days you lived,
 * even after changing time zones.
 */
export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon of that day, so adding days never trips over daylight-saving changes. */
export function dayToDate(day: DayKey): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}

export function addDays(day: DayKey, days: number): DayKey {
  const date = dayToDate(day);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: DayKey, to: DayKey): number {
  return Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / 86_400_000);
}

/** Monday of the day's week (weeks run Monday to Sunday). */
export function weekStart(day: DayKey): DayKey {
  const weekday = (dayToDate(day).getDay() + 6) % 7; // Monday = 0
  return addDays(day, -weekday);
}

/** `count` days ending with `last`, oldest first. */
export function lastDays(last: DayKey, count: number): DayKey[] {
  return Array.from({ length: count }, (_, i) => addDays(last, i - count + 1));
}
