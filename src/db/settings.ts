import type { SQLiteDatabase } from 'expo-sqlite';

import { clampDailyGoal, DEFAULT_DAILY_GOAL } from '@/src/study/dailyGoal';
import { sanitizeGroupPercent, type GroupPercent } from '@/src/study/learningQueue';
import { sanitizeThemeMode, type ThemeMode } from '@/src/theme/mode';
import { sanitizeModeWeights, type ModeWeights } from '@/src/study/studyFormat';

import { DEFAULT_ARCHIVE_AFTER_CORRECT } from './schema';
import type { Settings } from './types';

export const DEFAULT_REMINDER_HOUR = 19;
export const DEFAULT_REMINDER_MINUTE = 0;

type SettingsRow = {
  display_limit: number;
  active_deck_id: string | null;
  reminder_enabled: number | null;
  reminder_hour: number | null;
  reminder_minute: number | null;
  mode_weight_flashcard: number | null;
  mode_weight_choice: number | null;
  mode_weight_typed: number | null;
  daily_goal: number | null;
  learning_group_percent: number | null;
};

function clampHour(hour: number): number {
  return Math.max(0, Math.min(23, Math.round(hour)));
}

function clampMinute(minute: number): number {
  return Math.max(0, Math.min(59, Math.round(minute)));
}

export async function getSettings(db: SQLiteDatabase): Promise<Settings> {
  const row = await db.getFirstAsync<SettingsRow>(
    `SELECT display_limit, active_deck_id, reminder_enabled, reminder_hour, reminder_minute,
            mode_weight_flashcard, mode_weight_choice, mode_weight_typed, daily_goal,
            learning_group_percent
     FROM settings WHERE id = 1`
  );
  return {
    archiveAfterCorrect: row?.display_limit ?? DEFAULT_ARCHIVE_AFTER_CORRECT,
    activeDeckId: row?.active_deck_id ?? null,
    reminderEnabled: (row?.reminder_enabled ?? 0) === 1,
    reminderHour: clampHour(row?.reminder_hour ?? DEFAULT_REMINDER_HOUR),
    reminderMinute: clampMinute(row?.reminder_minute ?? DEFAULT_REMINDER_MINUTE),
    modeWeights: sanitizeModeWeights({
      flashcard: row?.mode_weight_flashcard ?? undefined,
      choice: row?.mode_weight_choice ?? undefined,
      typed: row?.mode_weight_typed ?? undefined,
    }),
    dailyGoal: clampDailyGoal(row?.daily_goal ?? DEFAULT_DAILY_GOAL),
    learningGroupPercent: sanitizeGroupPercent(row?.learning_group_percent),
  };
}

export const ARCHIVE_AFTER_CORRECT_MIN = 1;
export const ARCHIVE_AFTER_CORRECT_MAX = 100;

/**
 * Reads the "archive after N correct answers" field. Only a whole number
 * from 1 to 100 is accepted (Persian/Arabic digits too); anything else
 * (empty, 0, "abc", "5.5") is null.
 */
export function parseArchiveAfterCorrectInput(text: string): number | null {
  // Persian (۰–۹) and Arabic-Indic (٠–٩) keyboards send their own digits.
  const trimmed = text
    .trim()
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660));
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (value < ARCHIVE_AFTER_CORRECT_MIN || value > ARCHIVE_AFTER_CORRECT_MAX) return null;
  return value;
}

export async function setArchiveAfterCorrect(
  db: SQLiteDatabase,
  archiveAfterCorrect: number
): Promise<void> {
  const clamped = Math.max(1, Math.min(100, Math.round(archiveAfterCorrect)));
  await db.runAsync(
    `UPDATE settings SET display_limit = ? WHERE id = 1`,
    clamped
  );
}

export async function setActiveDeckId(
  db: SQLiteDatabase,
  deckId: string | null
): Promise<void> {
  await db.runAsync(
    `UPDATE settings SET active_deck_id = ? WHERE id = 1`,
    deckId
  );
}

export async function setModeWeights(
  db: SQLiteDatabase,
  weights: ModeWeights
): Promise<ModeWeights> {
  const clean = sanitizeModeWeights(weights);
  await db.runAsync(
    `UPDATE settings
     SET mode_weight_flashcard = ?, mode_weight_choice = ?, mode_weight_typed = ?
     WHERE id = 1`,
    clean.flashcard,
    clean.choice,
    clean.typed
  );
  return clean;
}

export async function setDailyGoal(db: SQLiteDatabase, goal: number): Promise<number> {
  const clean = clampDailyGoal(goal);
  await db.runAsync(`UPDATE settings SET daily_goal = ? WHERE id = 1`, clean);
  return clean;
}

export async function setLearningGroupPercent(
  db: SQLiteDatabase,
  percent: number
): Promise<GroupPercent> {
  const clean = sanitizeGroupPercent(percent);
  await db.runAsync(`UPDATE settings SET learning_group_percent = ? WHERE id = 1`, clean);
  return clean;
}

export async function getThemeMode(db: SQLiteDatabase): Promise<ThemeMode> {
  const row = await db.getFirstAsync<{ theme_mode: string | null }>(
    `SELECT theme_mode FROM settings WHERE id = 1`
  );
  return sanitizeThemeMode(row?.theme_mode);
}

export async function setThemeMode(db: SQLiteDatabase, mode: ThemeMode): Promise<ThemeMode> {
  const clean = sanitizeThemeMode(mode);
  await db.runAsync(`UPDATE settings SET theme_mode = ? WHERE id = 1`, clean);
  return clean;
}

export async function setStudyReminder(
  db: SQLiteDatabase,
  options: {
    enabled: boolean;
    hour: number;
    minute: number;
  }
): Promise<Settings> {
  const hour = clampHour(options.hour);
  const minute = clampMinute(options.minute);
  await db.runAsync(
    `UPDATE settings
     SET reminder_enabled = ?, reminder_hour = ?, reminder_minute = ?
     WHERE id = 1`,
    options.enabled ? 1 : 0,
    hour,
    minute
  );
  return getSettings(db);
}
