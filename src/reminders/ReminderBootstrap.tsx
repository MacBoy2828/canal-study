import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { getSettings } from '@/src/db/settings';
import {
  areStudyRemindersAvailable,
  syncStudyReminder,
} from '@/src/reminders/studyReminder';

/**
 * Tops up the rolling reminder schedule when the app starts and whenever it
 * comes back to the foreground, so the reminders never run out while the
 * app is in use. Never asks for permission.
 */
export function ReminderBootstrap() {
  const db = useSQLiteContext();

  useEffect(() => {
    if (!areStudyRemindersAvailable()) return;
    let cancelled = false;

    const refill = async () => {
      try {
        const settings = await getSettings(db);
        if (cancelled || !settings.reminderEnabled) return;
        await syncStudyReminder({
          enabled: true,
          hour: settings.reminderHour,
          minute: settings.reminderMinute,
          prompt: false,
        });
      } catch {
        // Reminder refresh is best-effort.
      }
    };

    void refill();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refill();
    });
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [db]);

  return null;
}
