import type { SQLiteDatabase } from 'expo-sqlite';

import { DEFAULT_DAILY_GOAL } from '@/src/study/dailyGoal';
import { DEFAULT_GROUP_PERCENT } from '@/src/study/learningQueue';
import { DEFAULT_MODE_WEIGHTS } from '@/src/study/studyFormat';

/**
 * Cards are archived after this many correct answers. Stored in the
 * `display_limit` column, which once counted showings instead.
 */
const DEFAULT_ARCHIVE_AFTER_CORRECT = 10;

/**
 * One-time data steps, tracked with SQLite's `user_version`:
 * 1 = archive by correct answers instead of by showings.
 */
const DATA_VERSION = 1;

type ColumnInfo = { name: string };

async function tableExists(db: SQLiteDatabase, name: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`,
    name
  );
  return !!row;
}

async function columnNames(
  db: SQLiteDatabase,
  table: string
): Promise<string[]> {
  const rows = await db.getAllAsync<ColumnInfo>(`PRAGMA table_info(${table})`);
  return rows.map((r) => r.name);
}

export const DATABASE_NAME = 'canal-study.db';

/**
 * Opens / migrates the on-device database.
 * Safe across APK updates: Android keeps app private storage when the same
 * package (`com.canalstudy.app`) is updated in place. Migrations only add
 * tables/columns or copy rows — they must never wipe user cards.
 */
export async function initDatabase(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS decks (
      id TEXT PRIMARY KEY NOT NULL,
      source_language TEXT NOT NULL,
      destination_language TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      display_limit INTEGER NOT NULL DEFAULT ${DEFAULT_ARCHIVE_AFTER_CORRECT},
      active_deck_id TEXT
    );
  `);

  await ensureSettingsColumns(db);
  // The settings row must exist before the legacy upgrade selects its pair.
  await db.runAsync(
    `INSERT OR IGNORE INTO settings (id, display_limit, active_deck_id) VALUES (1, ?, NULL)`,
    DEFAULT_ARCHIVE_AFTER_CORRECT
  );
  await migrateOrCreateCards(db);
  await ensureCardsColumns(db);
  await ensureReviewsTable(db);
  await ensureLearningState(db);

  await runDataSteps(db);
}

/**
 * One row per answer, kept as study history (streaks, daily counts,
 * charts). History starts when this table is created. Rows stay when a
 * card or pair is deleted, so past study days keep counting.
 */
async function ensureReviewsTable(db: SQLiteDatabase): Promise<void> {
  // milestones: badges already shown (each is shown once).
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      card_id TEXT NOT NULL,
      deck_id TEXT NOT NULL,
      reviewed_at INTEGER NOT NULL,
      day TEXT NOT NULL,
      correct INTEGER NOT NULL,
      mode TEXT NOT NULL,
      direction TEXT NOT NULL,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS reviews_day ON reviews (day);
    CREATE INDEX IF NOT EXISTS reviews_deck_day ON reviews (deck_id, day);
    CREATE INDEX IF NOT EXISTS reviews_card ON reviews (card_id);

    CREATE TABLE IF NOT EXISTS milestones (
      id TEXT PRIMARY KEY NOT NULL,
      achieved_at INTEGER NOT NULL
    );
  `);
}

/**
 * The per-pair learning group (see src/study/learningQueue.ts): one row
 * per card that joined the group, plus each pair's answer count. Cards
 * without a row are waiting. Added on top of existing data; the first
 * group is filled from your counters when Study opens.
 */
async function ensureLearningState(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS card_progress (
      card_id TEXT PRIMARY KEY NOT NULL,
      deck_id TEXT NOT NULL,
      stage TEXT NOT NULL DEFAULT 'learning',
      streak INTEGER NOT NULL DEFAULT 0,
      due_step INTEGER,
      level INTEGER NOT NULL DEFAULT 0,
      due_at INTEGER,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS card_progress_deck ON card_progress (deck_id);
  `);
  const cols = await columnNames(db, 'decks');
  if (!cols.includes('study_step')) {
    await db.execAsync(`ALTER TABLE decks ADD COLUMN study_step INTEGER NOT NULL DEFAULT 0`);
  }
  if (!cols.includes('last_card_id')) {
    await db.execAsync(`ALTER TABLE decks ADD COLUMN last_card_id TEXT`);
  }
  // Which side Study asks: 'mix', 'source-to-dest' or 'dest-to-source'.
  if (!cols.includes('question_direction')) {
    await db.execAsync(`ALTER TABLE decks ADD COLUMN question_direction TEXT NOT NULL DEFAULT 'mix'`);
  }
}

async function runDataSteps(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>(`PRAGMA user_version`);
  const version = row?.user_version ?? 0;
  if (version >= DATA_VERSION) return;

  if (version < 1) {
    // Cards were archived after N showings; the rule is now N correct
    // answers. Apply it once to existing cards, so cards archived while
    // still mostly wrong come back to study.
    const limitRow = await db.getFirstAsync<{ display_limit: number }>(
      `SELECT display_limit FROM settings WHERE id = 1`
    );
    const limit = Math.max(1, Math.min(100, Math.round(limitRow?.display_limit ?? DEFAULT_ARCHIVE_AFTER_CORRECT)));
    const now = Date.now();
    await db.runAsync(
      `UPDATE cards SET status = 'active', updated_at = ?
       WHERE status = 'archived' AND times_correct < ?`,
      now,
      limit
    );
    await db.runAsync(
      `UPDATE cards SET status = 'archived', updated_at = ?
       WHERE status = 'active' AND times_correct >= ?`,
      now,
      limit
    );
  }

  await db.execAsync(`PRAGMA user_version = ${DATA_VERSION}`);
}

async function ensureSettingsColumns(db: SQLiteDatabase): Promise<void> {
  const cols = await columnNames(db, 'settings');
  if (!cols.includes('active_deck_id')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN active_deck_id TEXT`
    );
  }
  if (!cols.includes('reminder_enabled')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN reminder_enabled INTEGER NOT NULL DEFAULT 0`
    );
  }
  if (!cols.includes('reminder_hour')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN reminder_hour INTEGER NOT NULL DEFAULT 19`
    );
  }
  if (!cols.includes('reminder_minute')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN reminder_minute INTEGER NOT NULL DEFAULT 0`
    );
  }
  // How often each study format appears (relative weights, 0 = off).
  const modeColumns = [
    ['mode_weight_flashcard', DEFAULT_MODE_WEIGHTS.flashcard],
    ['mode_weight_choice', DEFAULT_MODE_WEIGHTS.choice],
    ['mode_weight_typed', DEFAULT_MODE_WEIGHTS.typed],
  ] as const;
  if (!cols.includes('daily_goal')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN daily_goal INTEGER NOT NULL DEFAULT ${DEFAULT_DAILY_GOAL}`
    );
  }
  // Light/dark: 'system' follows the phone.
  if (!cols.includes('theme_mode')) {
    await db.execAsync(`ALTER TABLE settings ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'system'`);
  }
  if (!cols.includes('learning_group_percent')) {
    await db.execAsync(
      `ALTER TABLE settings ADD COLUMN learning_group_percent INTEGER NOT NULL DEFAULT ${DEFAULT_GROUP_PERCENT}`
    );
  }
  for (const [column, fallback] of modeColumns) {
    if (!cols.includes(column)) {
      await db.execAsync(
        `ALTER TABLE settings ADD COLUMN ${column} INTEGER NOT NULL DEFAULT ${fallback}`
      );
    }
  }
}

const CARDS_TABLE_SQL = (name: string) => `
  CREATE TABLE ${name} (
    id TEXT PRIMARY KEY NOT NULL,
    deck_id TEXT NOT NULL,
    source_text TEXT NOT NULL,
    destination_text TEXT NOT NULL,
    example_text TEXT NOT NULL DEFAULT '',
    times_shown INTEGER NOT NULL DEFAULT 0,
    times_correct INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (deck_id) REFERENCES decks(id) ON DELETE CASCADE
  );
`;

/**
 * Creates the cards table, or upgrades the original Dutch-only table
 * (`dutch`, `meaning` columns) into a "Dutch → English" pair.
 *
 * The upgrade runs in one transaction: if the app is killed halfway, the
 * old table is left as it was and the upgrade runs again next start. An
 * interrupted upgrade from older app versions (which did not use a
 * transaction) is recovered, and a table this code does not recognise is
 * kept under another name instead of being used or deleted.
 */
async function migrateOrCreateCards(db: SQLiteDatabase): Promise<void> {
  const hasCards = await tableExists(db, 'cards');
  const hasPartial = await tableExists(db, 'cards_migrated');

  if (!hasCards && hasPartial) {
    // An older version was killed after dropping `cards` but before
    // renaming the copy: the copy holds every card, so finish the job.
    await db.execAsync(`ALTER TABLE cards_migrated RENAME TO cards`);
    return;
  }
  if (!hasCards) {
    await db.execAsync(CARDS_TABLE_SQL('cards'));
    return;
  }

  const cols = await columnNames(db, 'cards');
  if (cols.includes('source_text') && cols.includes('deck_id')) {
    if (hasPartial) await db.execAsync(`DROP TABLE cards_migrated`);
    return;
  }

  if (!cols.includes('dutch') || !cols.includes('meaning')) {
    // Not a layout this app has ever written. Keep the data under another
    // name (nothing is deleted) and start with a working table.
    const keepAs = `cards_unrecognized_${Date.now()}`;
    await db.withTransactionAsync(async () => {
      await db.execAsync(`ALTER TABLE cards RENAME TO ${keepAs}`);
      await db.execAsync(CARDS_TABLE_SQL('cards'));
    });
    console.warn(`Canal Study: kept an unrecognised cards table as ${keepAs}`);
    return;
  }

  const legacyColumn = (name: string, fallback: string) =>
    cols.includes(name) ? name : fallback;

  await db.withTransactionAsync(async () => {
    const now = Date.now();
    const deckId = `deck_${now.toString(36)}_legacy`;

    // Left over from an earlier attempt that did not finish.
    if (hasPartial) await db.execAsync(`DROP TABLE cards_migrated`);

    await db.runAsync(
      `INSERT INTO decks (id, source_language, destination_language, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)`,
      deckId,
      'Dutch',
      'English',
      now,
      now
    );
    await db.execAsync(CARDS_TABLE_SQL('cards_migrated'));
    await db.runAsync(
      `INSERT INTO cards_migrated (
         id, deck_id, source_text, destination_text,
         times_shown, times_correct, status, created_at, updated_at
       )
       SELECT
         id, ?, dutch, meaning,
         ${legacyColumn('times_shown', '0')},
         ${legacyColumn('times_correct', '0')},
         ${legacyColumn('status', "'active'")},
         ${legacyColumn('created_at', String(now))},
         ${legacyColumn('updated_at', String(now))}
       FROM cards`,
      deckId
    );
    await db.execAsync(`DROP TABLE cards`);
    await db.execAsync(`ALTER TABLE cards_migrated RENAME TO cards`);
    await db.runAsync(`UPDATE settings SET active_deck_id = ? WHERE id = 1`, deckId);
  });
}

async function ensureCardsColumns(db: SQLiteDatabase): Promise<void> {
  const cols = await columnNames(db, 'cards');
  if (!cols.includes('example_text')) {
    await db.execAsync(
      `ALTER TABLE cards ADD COLUMN example_text TEXT NOT NULL DEFAULT ''`
    );
  }
}

export { DEFAULT_ARCHIVE_AFTER_CORRECT };
