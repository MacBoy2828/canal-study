import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  createCardId,
  reconcileStatusesForDisplayLimit,
} from '@/src/db/cards';
import { createDeck, listDecks } from '@/src/db/decks';
import { getSettings } from '@/src/db/settings';
import type { Deck } from '@/src/db/types';

import {
  deckKey,
  duplicateKey,
  looksLikeJson,
  parseBackup,
  parseCsv,
  serializeBackup,
  serializeCsv,
  type BackupDeck,
  type ImportCard,
} from './format';

type CardRow = {
  source_text: string;
  destination_text: string;
  example_text: string | null;
  times_shown: number;
  times_correct: number;
  status: 'active' | 'archived';
  created_at: number;
  updated_at: number;
};

/** Active and archived cards of one pair, oldest first. */
async function readDeckCards(db: SQLiteDatabase, deckId: string): Promise<BackupDeck['cards']> {
  const rows = await db.getAllAsync<CardRow>(
    `SELECT source_text, destination_text, example_text, times_shown, times_correct,
            status, created_at, updated_at
     FROM cards WHERE deck_id = ? ORDER BY created_at ASC`,
    deckId
  );
  return rows.map((row) => ({
    sourceText: row.source_text,
    destinationText: row.destination_text,
    exampleText: row.example_text ?? '',
    timesShown: row.times_shown,
    timesCorrect: row.times_correct,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));
}

// ---------------------------------------------------------------- export

export type ExportResult = { cardCount: number; deckCount: number };

function fileSafe(text: string): string {
  // Keep letters in any script (Persian too); drop characters file systems reject.
  return text.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-+|-+$/g, '') || 'pair';
}

function dateStamp(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function shareText(fileName: string, content: string, mimeType: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: title });
}

/** JSON backup of every pair, or only `deck` when given. */
export async function exportJson(db: SQLiteDatabase, deck?: Deck): Promise<ExportResult> {
  const decks = deck ? [deck] : await listDecks(db);
  const backupDecks: BackupDeck[] = [];
  for (const item of decks) {
    backupDecks.push({
      sourceLanguage: item.sourceLanguage,
      destinationLanguage: item.destinationLanguage,
      cards: await readDeckCards(db, item.id),
    });
  }
  const name = deck
    ? `canal-study-${fileSafe(deck.sourceLanguage)}-${fileSafe(deck.destinationLanguage)}-${dateStamp()}.json`
    : `canal-study-backup-${dateStamp()}.json`;
  await shareText(name, serializeBackup(backupDecks), 'application/json', 'Export Canal Study cards');
  return {
    deckCount: backupDecks.length,
    cardCount: backupDecks.reduce((sum, d) => sum + d.cards.length, 0),
  };
}

/** CSV of one pair: source, translation, example (active and archived cards). */
export async function exportCsv(db: SQLiteDatabase, deck: Deck): Promise<ExportResult> {
  const cards = await readDeckCards(db, deck.id);
  const name = `canal-study-${fileSafe(deck.sourceLanguage)}-${fileSafe(deck.destinationLanguage)}-${dateStamp()}.csv`;
  await shareText(name, serializeCsv(cards), 'text/csv', 'Export Canal Study cards');
  return { deckCount: 1, cardCount: cards.length };
}

// ---------------------------------------------------------------- import

export type ImportResult = {
  added: number;
  /** Already in the pair, or repeated within the file. */
  skipped: number;
  /** Rows or cards without both a word and a translation. */
  invalid: number;
  /** Pairs created because the backup had a pair this phone did not. */
  createdDecks: string[];
  format: 'json' | 'csv';
};

async function existingKeys(db: SQLiteDatabase, deckId: string): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ source_text: string; destination_text: string }>(
    `SELECT source_text, destination_text FROM cards WHERE deck_id = ?`,
    deckId
  );
  return new Set(rows.map((r) => duplicateKey(r.source_text, r.destination_text)));
}

/** Adds cards to a pair, skipping duplicates. Returns [added, skipped]. */
async function addCards(
  db: SQLiteDatabase,
  deckId: string,
  cards: ImportCard[]
): Promise<[number, number]> {
  const seen = await existingKeys(db, deckId);
  const now = Date.now();
  let added = 0;
  let skipped = 0;
  for (const card of cards) {
    const key = duplicateKey(card.sourceText, card.destinationText);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    const createdAt = card.createdAt ?? now;
    await db.runAsync(
      `INSERT INTO cards (
        id, deck_id, source_text, destination_text, example_text,
        times_shown, times_correct, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      createCardId(),
      deckId,
      card.sourceText,
      card.destinationText,
      card.exampleText,
      card.timesShown ?? 0,
      card.timesCorrect ?? 0,
      card.status ?? 'active',
      createdAt,
      card.updatedAt ?? createdAt
    );
    added += 1;
  }
  if (added > 0) {
    await db.runAsync(`UPDATE decks SET updated_at = ? WHERE id = ?`, now, deckId);
  }
  return [added, skipped];
}

/**
 * Imports already-read file text. JSON backups go into the pairs named in
 * the file (created when missing); CSV goes into `activeDeck`.
 * Runs in one transaction: a failure adds nothing.
 */
export async function importText(
  db: SQLiteDatabase,
  fileName: string,
  text: string,
  activeDeck: Deck | null
): Promise<ImportResult> {
  if (looksLikeJson(fileName, text)) {
    const parsed = parseBackup(text);
    const result: ImportResult = {
      added: 0,
      skipped: 0,
      invalid: parsed.invalid,
      createdDecks: [],
      format: 'json',
    };
    await db.withExclusiveTransactionAsync(async (txn) => {
      const byName = new Map(
        (await listDecks(txn)).map((d) => [deckKey(d.sourceLanguage, d.destinationLanguage), d])
      );
      for (const item of parsed.decks) {
        const key = deckKey(item.sourceLanguage, item.destinationLanguage);
        let deck = byName.get(key);
        if (!deck) {
          deck = await createDeck(txn, {
            sourceLanguage: item.sourceLanguage,
            destinationLanguage: item.destinationLanguage,
          });
          byName.set(key, deck);
          result.createdDecks.push(`${deck.sourceLanguage} → ${deck.destinationLanguage}`);
        }
        const [added, skipped] = await addCards(txn, deck.id, item.cards);
        result.added += added;
        result.skipped += skipped;
      }
      // Imported counters follow this phone's display limit, like every other card.
      const { displayLimit } = await getSettings(txn);
      await reconcileStatusesForDisplayLimit(txn, displayLimit);
    });
    return result;
  }

  if (!activeDeck) {
    throw new Error('Create or choose a language pair before importing a CSV file.');
  }
  const parsed = parseCsv(text);
  const result: ImportResult = {
    added: 0,
    skipped: 0,
    invalid: parsed.invalid,
    createdDecks: [],
    format: 'csv',
  };
  await db.withExclusiveTransactionAsync(async (txn) => {
    const [added, skipped] = await addCards(txn, activeDeck.id, parsed.cards);
    result.added = added;
    result.skipped = skipped;
  });
  return result;
}

/** Lets the user pick a JSON or CSV file. Null when they cancel. */
export async function pickImportFile(): Promise<{ name: string; text: string } | null> {
  const picked = await DocumentPicker.getDocumentAsync({
    // CSV files arrive with many different MIME types on Android; accept any
    // file and decide by name and content.
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (picked.canceled || !picked.assets?.length) return null;
  const asset = picked.assets[0];
  const file = new File(asset.uri);
  const text = await file.text();
  return { name: asset.name ?? '', text };
}
