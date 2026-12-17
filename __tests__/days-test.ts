import { addDays, dayKey, daysBetween, lastDays, weekStart } from '@/src/study/days';

// Dutch time, with daylight-saving switches on 2026-03-29 and 2026-10-25.
process.env.TZ = 'Europe/Amsterdam';

describe('days', () => {
  test('dayKey uses local time', () => {
    expect(dayKey(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05');
    expect(dayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  test('adding days across month, year and daylight-saving changes', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(addDays('2026-10-26', -2)).toBe('2026-10-24');
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-10-30', '2026-10-20')).toBe(-10);
  });

  test('weeks start on Monday', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14'); // Thursday
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // Monday
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sunday
  });

  test('lastDays is oldest first and ends with the given day', () => {
    expect(lastDays('2026-03-01', 3)).toEqual(['2026-02-27', '2026-02-28', '2026-03-01']);
  });
});
