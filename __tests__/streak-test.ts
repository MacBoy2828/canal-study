import { computeStreak } from '@/src/study/streak';

process.env.TZ = 'Europe/Amsterdam';

const noFreeze = (days: string[], today: string) => {
  const { current, best, studiedToday } = computeStreak(days, today, 0);
  return { current, best, studiedToday };
};

describe('computeStreak without freezes', () => {
  test('no study days', () => {
    expect(computeStreak([], '2026-12-17')).toEqual({
      current: 0,
      best: 0,
      studiedToday: false,
      frozenDays: [],
      freezesLeftThisWeek: 1,
    });
  });

  test('days in a row up to today', () => {
    expect(noFreeze(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17')).toEqual({
      current: 3,
      best: 3,
      studiedToday: true,
    });
  });

  test('today not studied yet: the streak up to yesterday still counts', () => {
    expect(noFreeze(['2026-12-15', '2026-12-16'], '2026-12-17')).toEqual({
      current: 2,
      best: 2,
      studiedToday: false,
    });
  });

  test('a missed day breaks the streak, the best run is kept', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-15'];
    expect(noFreeze(days, '2026-12-17')).toEqual({ current: 0, best: 4, studiedToday: false });
  });

  test('runs across month ends and daylight-saving changes', () => {
    const days = ['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-31', '2026-11-01'];
    expect(noFreeze(days, '2026-11-01')).toEqual({ current: 2, best: 3, studiedToday: true });
    expect(noFreeze(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30').current).toBe(3);
  });

  test('duplicates and days after today are ignored', () => {
    const days = ['2026-12-16', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
    expect(noFreeze(days, '2026-12-17')).toEqual({ current: 2, best: 2, studiedToday: true });
  });
});

describe('streak freezes (one per week, Monday to Sunday)', () => {
  test('one missed day is covered and the streak continues', () => {
    // Mon 14, Tue 15 missed, Wed 16, Thu 17
    const s = computeStreak(['2026-12-14', '2026-12-16', '2026-12-17'], '2026-12-17');
    expect(s).toMatchObject({ current: 3, best: 3, frozenDays: ['2026-12-15'], freezesLeftThisWeek: 0 });
  });

  test('a second missed day in the same week ends the streak', () => {
    // Mon 14, Tue 15 missed (frozen), Wed 16, Thu 17 missed, Fri 18
    const s = computeStreak(['2026-12-14', '2026-12-16', '2026-12-18'], '2026-12-18');
    expect(s).toMatchObject({ current: 1, best: 2, frozenDays: ['2026-12-15'] });
  });

  test('each week has its own freeze', () => {
    // Missed Fri 11 (week of Dec 7) and Tue 15 (week of Dec 14)
    const days = ['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-16'];
    const s = computeStreak(days, '2026-12-16');
    expect(s).toMatchObject({ current: 6, frozenDays: ['2026-12-11', '2026-12-15'], freezesLeftThisWeek: 0 });
  });

  test('two missed days in a row are never covered', () => {
    const s = computeStreak(['2026-12-14', '2026-12-17'], '2026-12-17');
    expect(s).toMatchObject({ current: 1, best: 1, frozenDays: [], freezesLeftThisWeek: 1 });
  });

  test('missed yesterday, today still open: a freeze keeps the streak alive', () => {
    const s = computeStreak(['2026-12-14', '2026-12-15'], '2026-12-17');
    expect(s).toMatchObject({ current: 2, studiedToday: false, frozenDays: ['2026-12-16'] });
  });

  test('missed yesterday and the day before: the streak is over', () => {
    expect(computeStreak(['2026-12-14'], '2026-12-17').current).toBe(0);
  });

  test('a freeze never starts a streak', () => {
    expect(computeStreak(['2026-12-17'], '2026-12-17').frozenDays).toEqual([]);
  });
});
