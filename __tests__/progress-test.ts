import { createCard, gradeCard } from '@/src/db/cards';
import { createDeck } from '@/src/db/decks';
import { getDayTotals, getStudyDays } from '@/src/db/progress';
import { initDatabase } from '@/src/db/schema';
import { getHardestCards } from '@/src/db/stats';
import { nextFocusCard, recordFocusAnswer, startFocusRun } from '@/src/study/focusRun';
import {
  dailySeries,
  emptyDay,
  formatDuration,
  heatLevel,
  heatmapWeeks,
  monthLabels,
  percent,
  rollingAccuracy,
  type DayTotals,
} from '@/src/study/progress';
import { createMemoryDb } from './helpers/memoryDb';

process.env.TZ = 'Europe/Amsterdam';

const day = (d: string, answered: number, correct: number): DayTotals => ({
  ...emptyDay(d),
  answered,
  correct,
});

describe('progress helpers', () => {
  test('dailySeries fills the days without answers', () => {
    const series = dailySeries([day('2026-12-15', 4, 3)], '2026-12-17', 4);
    expect(series.map((d) => [d.day, d.answered])).toEqual([
      ['2026-12-14', 0],
      ['2026-12-15', 4],
      ['2026-12-16', 0],
      ['2026-12-17', 0],
    ]);
  });

  test('rolling accuracy over the last days, null without answers', () => {
    const series = dailySeries(
      [day('2026-12-12', 10, 5), day('2026-12-14', 10, 10)],
      '2026-12-14',
      5
    );
    expect(rollingAccuracy(series, 2)).toEqual([null, null, 0.5, 0.5, 1]);
    expect(rollingAccuracy(series, 7)[4]).toBe(0.75);
  });

  test('calendar shades', () => {
    expect([0, 1, 9, 10, 19, 20, 39, 40, 500].map(heatLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });

  test('calendar weeks: Monday on top, this week last, future days marked', () => {
    const weeks = heatmapWeeks([day('2026-12-17', 25, 20)], '2026-12-17', 3);
    expect(weeks).toHaveLength(3);
    expect(weeks[0][0].day).toBe('2026-11-30');
    const thisWeek = weeks[2];
    expect(thisWeek[0].day).toBe('2026-12-14');
    expect(thisWeek[3]).toMatchObject({ day: '2026-12-17', answered: 25, level: 3, future: false });
    expect(thisWeek[4].future).toBe(true);
  });

  test('month labels never crowd each other', () => {
    // Columns start 2026-11-30; December starts in column 0's week.
    const labels = monthLabels(heatmapWeeks([], '2027-02-10', 11));
    const used = labels.map((l, i) => (l ? i : -1)).filter((i) => i >= 0);
    for (let i = 1; i < used.length; i += 1) expect(used[i] - used[i - 1]).toBeGreaterThanOrEqual(3);
    expect(labels.filter(Boolean)).toEqual(['Dec', 'Jan', 'Feb']);
  });

  test('durations and percentages', () => {
    expect(formatDuration(44_600)).toBe('45 s');
    expect(formatDuration(12 * 60_000)).toBe('12 min');
    expect(formatDuration(65 * 60_000)).toBe('1 h 5 min');
    expect(formatDuration(120 * 60_000)).toBe('2 h');
    expect(percent(0, 0)).toBeNull();
    expect(percent(2, 3)).toBe('67%');
  });
});

describe('hard-words run', () => {
  test('asks each card once, skips cards that left Study, then ends', () => {
    let run = startFocusRun(1, 'd', 'Hard words', ['a', 'b', 'a', 'c'], () => 0.999);
    expect(run.total).toBe(3);
    const available = new Set(['a', 'c']); // b was archived meanwhile
    let next = nextFocusCard(run, available);
    expect(next.run.total).toBe(2);
    run = recordFocusAnswer(next.run, next.cardId!, true);
    next = nextFocusCard(run, available);
    run = recordFocusAnswer(next.run, next.cardId!, false);
    next = nextFocusCard(run, available);
    expect(next.cardId).toBeNull();
    expect(next.run).toMatchObject({ done: true, answered: 2, correct: 1, total: 2 });
  });

  test('an empty list is done right away', () => {
    expect(startFocusRun(1, 'd', 'Hard words', []).done).toBe(true);
  });
});

describe('history queries', () => {
  test('totals per day and the list of study days', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    const deck = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    const card = await createCard(db, deck.id, { sourceText: 'huis', destinationText: 'خانه' });
    const r = { mode: 'flashcard', direction: 'source-to-dest' } as const;
    await gradeCard(db, card.id, true, 100, { ...r, durationMs: 3000 }, new Date(2026, 11, 15, 23, 50));
    await gradeCard(db, card.id, false, 100, { ...r, durationMs: 5000 }, new Date(2026, 11, 16, 0, 10));
    await gradeCard(db, card.id, true, 100, { ...r, durationMs: 2000 }, new Date(2026, 11, 16, 8));

    expect(await getDayTotals(db, '2026-12-16')).toEqual([
      { day: '2026-12-16', answered: 2, correct: 1, durationMs: 7000, archived: 0 },
    ]);
    expect(await getStudyDays(db)).toEqual(['2026-12-15', '2026-12-16']);
  });

  test('hardest words: most wrong answers first, not lowest percentage', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    const deck = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    const often = await createCard(db, deck.id, { sourceText: 'often', destinationText: 'x' });
    const rare = await createCard(db, deck.id, { sourceText: 'rare', destinationText: 'y' });
    for (const ok of [false, false, false, true, true, true, true, true, true, true]) {
      await gradeCard(db, often.id, ok, 100); // 3 wrong, 70% right
    }
    await gradeCard(db, rare.id, false, 100);
    await gradeCard(db, rare.id, false, 100); // 2 wrong, 0% right
    expect((await getHardestCards(db, deck.id)).map((c) => c.sourceText)).toEqual(['often', 'rare']);
  });
});
