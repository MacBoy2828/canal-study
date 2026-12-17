import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { refreshStudyReminder } from '@/src/reminders/refreshStudyReminder';
import { areStudyRemindersAvailable } from '@/src/reminders/studyReminder';

/**
 * Tops up the rolling reminder schedule (with current streak text) when the
 * app starts and whenever it comes back to the foreground, so the reminders
 * never run out while the app is in use. Never asks for permission.
 */
export function ReminderBootstrap() {
  const db = useSQLiteContext();

  useEffect(() => {
    if (!areStudyRemindersAvailable()) return;
    void refreshStudyReminder(db);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshStudyReminder(db);
    });
    return () => subscription.remove();
  }, [db]);

  return null;
}
