import { computeStreak } from '@/src/study/streak';

process.env.TZ = 'Europe/Amsterdam';

describe('computeStreak', () => {
  test('no study days', () => {
    expect(computeStreak([], '2026-12-17')).toEqual({ current: 0, best: 0, studiedToday: false });
  });

  test('days in a row up to today', () => {
    expect(computeStreak(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17')).toEqual({
      current: 3,
      best: 3,
      studiedToday: true,
    });
  });

  test('today not studied yet: the streak up to yesterday still counts', () => {
    expect(computeStreak(['2026-12-15', '2026-12-16'], '2026-12-17')).toEqual({
      current: 2,
      best: 2,
      studiedToday: false,
    });
  });

  test('a missed day (yesterday) breaks the streak, the best run is kept', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-15'];
    expect(computeStreak(days, '2026-12-17')).toEqual({ current: 0, best: 4, studiedToday: false });
  });

  test('runs across month ends and daylight-saving changes', () => {
    const days = ['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-31', '2026-11-01'];
    expect(computeStreak(days, '2026-11-01')).toEqual({ current: 2, best: 3, studiedToday: true });
    expect(computeStreak(['2026-03-28', '2026-03-29', '2026-03-30'], '2026-03-30').current).toBe(3);
  });

  test('duplicates and days after today are ignored', () => {
    const days = ['2026-12-16', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
    expect(computeStreak(days, '2026-12-17')).toEqual({ current: 2, best: 2, studiedToday: true });
  });
});
