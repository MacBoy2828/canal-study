import { GENERIC_REMINDER, reminderText } from '@/src/reminders/reminderText';
import type { Streak } from '@/src/study/streak';

process.env.TZ = 'Europe/Amsterdam';

const streak = (current: number, studiedToday: boolean): Streak => ({
  current,
  best: current,
  studiedToday,
  frozenDays: [],
  freezesLeftThisWeek: 1,
});
const now = new Date(2026, 11, 17, 9); // Thursday morning
const tonight = new Date(2026, 11, 17, 19);
const tomorrow = new Date(2026, 11, 18, 19);
const later = new Date(2026, 11, 19, 19);

describe('reminder text', () => {
  test('no streak: the general text', () => {
    expect(reminderText(tonight, streak(0, false), now)).toEqual(GENERIC_REMINDER);
    expect(reminderText(tonight, null, now)).toEqual(GENERIC_REMINDER);
  });

  test('not studied yet today: tonight warns about the streak', () => {
    expect(reminderText(tonight, streak(12, false), now).title).toBe('Don’t lose your 12-day streak');
    // Tomorrow is unknown: if today is skipped the streak may be gone.
    expect(reminderText(tomorrow, streak(12, false), now)).toEqual(GENERIC_REMINDER);
  });

  test('already studied today: tonight is a pat on the back, tomorrow warns', () => {
    expect(reminderText(tonight, streak(12, true), now).title).toBe('12-day streak 🔥');
    expect(reminderText(tomorrow, streak(12, true), now).title).toBe('Don’t lose your 12-day streak');
    expect(reminderText(later, streak(12, true), now)).toEqual(GENERIC_REMINDER);
  });
});
