import { addDays, dayKey } from '@/src/study/days';
import type { Streak } from '@/src/study/streak';

export type ReminderText = { title: string; body: string };

export const GENERIC_REMINDER: ReminderText = {
  title: 'Time to study',
  body: 'A few minutes with Canal Study keeps your words fresh.',
};

const days = (n: number) => `${n}-day streak`;

/**
 * The text of a reminder that fires at `at`, given the streak now. Only the
 * reminders for today and tomorrow can know the streak; later ones (the app
 * was not opened in between, so the streak has likely ended) stay general.
 */
export function reminderText(at: Date, streak: Streak | null, now: Date = new Date()): ReminderText {
  if (!streak || streak.current === 0) return GENERIC_REMINDER;
  const today = dayKey(now);
  const day = dayKey(at);

  if (day === today) {
    return streak.studiedToday
      ? {
          title: `${days(streak.current)} 🔥`,
          body: 'Nice work today. Fancy a few more cards?',
        }
      : {
          title: `Don’t lose your ${days(streak.current)}`,
          body: 'A few cards today keep it going.',
        };
  }
  if (day === addDays(today, 1) && streak.studiedToday) {
    return {
      title: `Don’t lose your ${days(streak.current)}`,
      body: 'A few cards today keep it going.',
    };
  }
  return GENERIC_REMINDER;
}
