import { addDays, dayToDate, lastDays, weekStart, type DayKey } from './days';

/** Answers given on one day (all pairs). */
export type DayTotals = {
  day: DayKey;
  answered: number;
  correct: number;
  durationMs: number;
  /** Cards that reached the Archive with that day's answers. */
  archived: number;
};

export const emptyDay = (day: DayKey): DayTotals => ({
  day,
  answered: 0,
  correct: 0,
  durationMs: 0,
  archived: 0,
});

export function totalsByDay(rows: DayTotals[]): Map<DayKey, DayTotals> {
  return new Map(rows.map((row) => [row.day, row]));
}

/** One entry per day, oldest first, with empty days filled in. */
export function dailySeries(rows: DayTotals[], today: DayKey, count: number): DayTotals[] {
  const byDay = totalsByDay(rows);
  return lastDays(today, count).map((day) => byDay.get(day) ?? emptyDay(day));
}

/**
 * Share of correct answers over the `window` days ending on each day
 * (0–1), or null when there were no answers in that window.
 */
export function rollingAccuracy(series: DayTotals[], window = 7): (number | null)[] {
  return series.map((_, index) => {
    let answered = 0;
    let correct = 0;
    for (let i = Math.max(0, index - window + 1); i <= index; i += 1) {
      answered += series[i].answered;
      correct += series[i].correct;
    }
    return answered > 0 ? correct / answered : null;
  });
}

/** Calendar shade 0 (none) to 4 (a lot), by cards answered that day. */
export function heatLevel(answered: number): 0 | 1 | 2 | 3 | 4 {
  if (answered <= 0) return 0;
  if (answered < 10) return 1;
  if (answered < 20) return 2;
  if (answered < 40) return 3;
  return 4;
}

export type HeatCell = { day: DayKey; answered: number; level: 0 | 1 | 2 | 3 | 4; future: boolean };

/**
 * Columns of weeks (Monday at the top), oldest first, the last column being
 * this week. Days after today are marked as future.
 */
export function heatmapWeeks(rows: DayTotals[], today: DayKey, weeks: number): HeatCell[][] {
  const byDay = totalsByDay(rows);
  const firstMonday = addDays(weekStart(today), -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = addDays(firstMonday, w * 7 + d);
      const answered = byDay.get(day)?.answered ?? 0;
      return { day, answered, level: heatLevel(answered), future: day > today };
    })
  );
}

/**
 * Short month name over the week column where a month starts (and over the
 * first column), else ''. A label too close to the previous one is left
 * out, so names never overlap.
 */
export function monthLabels(weeksOfCells: HeatCell[][], minColumnsApart = 3): string[] {
  const name = (day: DayKey) => dayToDate(day).toLocaleString('en-US', { month: 'short' });
  const starts = weeksOfCells
    .map((week, index) => ({ index, first: week.find((cell) => cell.day.endsWith('-01')) }))
    .filter((s): s is { index: number; first: HeatCell } => !!s.first);
  const labels = weeksOfCells.map(() => '');
  // The first column names its month only if no month starts right after it.
  if (weeksOfCells.length > 0 && (starts[0]?.index ?? Infinity) >= minColumnsApart) {
    labels[0] = name(weeksOfCells[0][0].day);
  }
  let last = labels[0] ? 0 : -Infinity;
  for (const { index, first } of starts) {
    if (index - last < minColumnsApart) continue;
    labels[index] = name(first.day);
    last = index;
  }
  return labels;
}

/** "45 s", "12 min", "1 h 5 min". */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

/** "73%", or null without answers. */
export function percent(correct: number, answered: number): string | null {
  if (answered <= 0) return null;
  return `${Math.round((Math.min(correct, answered) / answered) * 100)}%`;
}
