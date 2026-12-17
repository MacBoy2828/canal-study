import type { SQLiteDatabase } from 'expo-sqlite';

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
  await migrateOrCreateCards(db);
  await ensureCardsColumns(db);

  await db.runAsync(
    `INSERT OR IGNORE INTO settings (id, display_limit, active_deck_id) VALUES (1, ?, NULL)`,
    DEFAULT_ARCHIVE_AFTER_CORRECT
  );

  await runDataSteps(db);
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
  for (const [column, fallback] of modeColumns) {
    if (!cols.includes(column)) {
      await db.execAsync(
        `ALTER TABLE settings ADD COLUMN ${column} INTEGER NOT NULL DEFAULT ${fallback}`
      );
    }
  }
}

async function migrateOrCreateCards(db: SQLiteDatabase): Promise<void> {
  const exists = await tableExists(db, 'cards');

  if (!exists) {
    await db.execAsync(`
      CREATE TABLE cards (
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
    `);
    return;
  }

  const cols = await columnNames(db, 'cards');
  if (cols.includes('source_text') && cols.includes('deck_id')) {
    return;
  }

  if (!cols.includes('dutch')) {
    return;
  }

  const now = Date.now();
  const deckId = `deck_${now.toString(36)}_legacy`;

  await db.runAsync(
    `INSERT INTO decks (id, source_language, destination_language, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)`,
    deckId,
    'Dutch',
    'English',
    now,
    now
  );

  await db.execAsync(`
    CREATE TABLE cards_migrated (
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

    INSERT INTO cards_migrated (
      id, deck_id, source_text, destination_text,
      times_shown, times_correct, status, created_at, updated_at
    )
    SELECT
      id, '${deckId}', dutch, meaning,
      times_shown, times_correct, status, created_at, updated_at
    FROM cards;

    DROP TABLE cards;
    ALTER TABLE cards_migrated RENAME TO cards;
  `);

  await db.runAsync(
    `UPDATE settings SET active_deck_id = ? WHERE id = 1`,
    deckId
  );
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
