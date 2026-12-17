import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';

import type { Streak } from '@/src/study/streak';

import { GENERIC_REMINDER, reminderText } from './reminderText';

export const STUDY_REMINDER_ID = 'canal-study-daily-reminder';
export const STUDY_REMINDER_CHANNEL_ID = 'study-reminders';
/**
 * Android: how many days of one-off reminders are kept scheduled ahead.
 * The window is topped up whenever the app is opened or brought back.
 */
export const ROLLING_DAYS = 30;

type NotificationsModule = typeof import('expo-notifications');

let notifications: NotificationsModule | null | undefined;
let handlerReady = false;

/**
 * Android Expo Go throws if expo-notifications is imported (remote push
 * was removed in SDK 53). Local reminders still work in a real APK.
 */
export function areStudyRemindersAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android' && isRunningInExpoGo()) return false;
  return true;
}

function loadNotifications(): NotificationsModule | null {
  if (notifications !== undefined) return notifications;
  if (!areStudyRemindersAvailable()) {
    notifications = null;
    return null;
  }
  // Lazy require so Expo Go never evaluates the notifications package.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  notifications = require('expo-notifications') as NotificationsModule;
  if (!handlerReady) {
    notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
    handlerReady = true;
  }
  return notifications;
}

export function formatReminderTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function nextOccurrences(
  hour: number,
  minute: number,
  count: number,
  now: Date = new Date()
): Date[] {
  const dates: Date[] = [];
  const cursor = new Date(now.getTime());
  cursor.setSeconds(0, 0);
  cursor.setHours(hour, minute, 0, 0);
  if (cursor.getTime() <= now.getTime() + 15_000) {
    cursor.setDate(cursor.getDate() + 1);
  }
  for (let i = 0; i < count; i += 1) {
    const date = new Date(cursor);
    date.setDate(cursor.getDate() + i);
    dates.push(date);
  }
  return dates;
}

async function ensureAndroidChannel(): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications || Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(STUDY_REMINDER_CHANNEL_ID, {
    name: 'Study reminders',
    description: 'Daily reminders to keep studying',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#E85A3A',
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
  });
}

export async function openExactAlarmSettings(): Promise<void> {
  if (Platform.OS !== 'android' || Platform.Version < 31) return;
  const pkg =
    Constants.expoConfig?.android?.package ??
    Constants.easConfig?.projectId ??
    'com.canalstudy.app';
  try {
    await IntentLauncher.startActivityAsync(
      'android.settings.REQUEST_SCHEDULE_EXACT_ALARM',
      { data: `package:${pkg}` }
    );
  } catch {
    try {
      await IntentLauncher.startActivityAsync(
        IntentLauncher.ActivityAction.APPLICATION_DETAILS_SETTINGS,
        { data: `package:${pkg}` }
      );
    } catch {
      // User can still enable alarms manually in system settings.
    }
  }
}

export async function getNotificationPermissionGranted(): Promise<boolean> {
  const Notifications = loadNotifications();
  if (!Notifications) return false;
  const settings = await Notifications.getPermissionsAsync();
  return (
    settings.granted ||
    settings.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

export async function requestNotificationPermission(): Promise<boolean> {
  const Notifications = loadNotifications();
  if (!Notifications) return false;
  await ensureAndroidChannel();
  const existing = await Notifications.getPermissionsAsync();
  if (
    existing.granted ||
    existing.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  ) {
    return true;
  }
  const requested = await Notifications.requestPermissionsAsync({
    ios: {
      allowAlert: true,
      allowBadge: false,
      allowSound: true,
    },
  });
  return (
    requested.granted ||
    requested.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  );
}

async function cancelAllReminderNotifications(): Promise<void> {
  const Notifications = loadNotifications();
  if (!Notifications) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter(
        (item) =>
          item.identifier === STUDY_REMINDER_ID ||
          item.identifier.startsWith(`${STUDY_REMINDER_ID}-`)
      )
      .map((item) =>
        Notifications.cancelScheduledNotificationAsync(item.identifier)
      )
  );
}

export async function cancelStudyReminder(): Promise<void> {
  await cancelAllReminderNotifications();
}

export async function scheduleStudyReminder(
  hour: number,
  minute: number,
  options: { prompt?: boolean; streak?: Streak | null } = {}
): Promise<boolean> {
  const Notifications = loadNotifications();
  if (!Notifications) return false;

  // Background refreshes must not pop a permission dialog.
  const granted =
    options.prompt === false
      ? await getNotificationPermissionGranted()
      : await requestNotificationPermission();
  if (!granted) return false;

  await ensureAndroidChannel();
  await cancelAllReminderNotifications();

  const content = {
    ...GENERIC_REMINDER,
    sound: true as const,
    ...(Platform.OS === 'android'
      ? { channelId: STUDY_REMINDER_CHANNEL_ID }
      : {}),
  };

  // Exactly one kind of trigger per platform. Scheduling both a one-off
  // and a repeating reminder for the same minute made Android show two.
  if (Platform.OS === 'android') {
    // One-off exact DATE triggers fire more reliably on Android than a
    // repeating DAILY trigger, which the OS may delay until the next wake.
    const dates = nextOccurrences(hour, minute, ROLLING_DAYS);
    await Promise.all(
      dates.map((date, index) =>
        Notifications.scheduleNotificationAsync({
          identifier: `${STUDY_REMINDER_ID}-${index}`,
          // Today's and tomorrow's reminders mention the streak.
          content: { ...content, ...reminderText(date, options.streak ?? null) },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date,
            channelId: STUDY_REMINDER_CHANNEL_ID,
          },
        })
      )
    );
  } else {
    // iOS keeps repeating triggers reliably (and caps pending ones at 64).
    await Notifications.scheduleNotificationAsync({
      identifier: STUDY_REMINDER_ID,
      content,
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
      },
    });
  }

  return true;
}

let syncQueue: Promise<unknown> = Promise.resolve();

/**
 * Cancels and re-creates the reminder schedule. Calls run one at a time so
 * two screens refreshing together cannot interleave cancel and schedule.
 * Pass `prompt: false` for background refreshes (no permission dialog).
 */
export function syncStudyReminder(options: {
  enabled: boolean;
  hour: number;
  minute: number;
  prompt?: boolean;
  /** For streak-aware reminder text (Android). */
  streak?: Streak | null;
}): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    if (!areStudyRemindersAvailable()) return false;
    if (!options.enabled) {
      await cancelStudyReminder();
      return true;
    }
    return scheduleStudyReminder(options.hour, options.minute, {
      prompt: options.prompt,
      streak: options.streak,
    });
  };
  const result = syncQueue.then(run, run);
  syncQueue = result.catch(() => undefined);
  return result;
}
