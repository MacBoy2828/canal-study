import type { SQLiteDatabase } from 'expo-sqlite';

import { getStudyDays } from '@/src/db/progress';
import { getSettings } from '@/src/db/settings';
import { dayKey } from '@/src/study/days';
import { computeStreak, type Streak } from '@/src/study/streak';

import { areStudyRemindersAvailable, syncStudyReminder } from './studyReminder';

export async function currentStreak(db: SQLiteDatabase): Promise<Streak> {
  return computeStreak(await getStudyDays(db), dayKey(new Date()));
}

/**
 * Re-creates the reminders (if on) with up-to-date streak text. Never asks
 * for permission. Best-effort: errors are ignored.
 */
export async function refreshStudyReminder(db: SQLiteDatabase): Promise<void> {
  if (!areStudyRemindersAvailable()) return;
  try {
    const settings = await getSettings(db);
    if (!settings.reminderEnabled) return;
    await syncStudyReminder({
      enabled: true,
      hour: settings.reminderHour,
      minute: settings.reminderMinute,
      prompt: false,
      streak: await currentStreak(db),
    });
  } catch {
    // Reminder refresh is best-effort.
  }
}
