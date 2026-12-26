import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteDatabase } from 'expo-sqlite';

import {
  createCardId,
  reconcileArchiveStatuses,
} from '@/src/db/cards';
import { createDeck, listDecks, setQuestionDirection } from '@/src/db/decks';
import { getDeckStep, saveProgress } from '@/src/db/learning';
import { getSettings } from '@/src/db/settings';
import type { Deck } from '@/src/db/types';

import {
  deckKey,
  duplicateKey,
  looksLikeJson,
  parseBackup,
  parseCsv,
  reviewKey,
  serializeBackup,
  serializeCsv,
  type BackupDeck,
  type BackupLearning,
  type BackupReview,
  type ImportCard,
} from './format';

type CardRow = {
  stage: 'learning' | 'learned' | null;
  streak: number | null;
  due_step: number | null;
  level: number | null;
  due_at: number | null;
  source_text: string;
  destination_text: string;
  example_text: string | null;
  times_shown: number;
  times_correct: number;
  status: 'active' | 'archived';
  created_at: number;
  updated_at: number;
};

function toBackupLearning(row: CardRow, step: number): BackupLearning | undefined {
  if (row.stage === 'learned') {
    return { stage: 'learned', streak: row.streak ?? 0, dueIn: null, level: row.level ?? 0, dueAt: row.due_at ?? 0 };
  }
  if (row.stage === 'learning') {
    return {
      stage: 'learning',
      streak: row.streak ?? 0,
      dueIn: row.due_step === null ? null : Math.max(0, row.due_step - step),
      level: 0,
      dueAt: null,
    };
  }
  return undefined;
}

/** Active and archived cards of one pair, oldest first. */
async function readDeckCards(db: SQLiteDatabase, deckId: string): Promise<BackupDeck['cards']> {
  const { step } = await getDeckStep(db, deckId);
  const rows = await db.getAllAsync<CardRow>(
    `SELECT c.source_text, c.destination_text, c.example_text, c.times_shown, c.times_correct,
            c.status, c.created_at, c.updated_at,
            p.stage, p.streak, p.due_step, p.level, p.due_at
     FROM cards c LEFT JOIN card_progress p ON p.card_id = c.id
     WHERE c.deck_id = ? ORDER BY c.created_at ASC`,
    deckId
  );
  return rows.map((row) => ({
    ...cardFields(row),
    ...(toBackupLearning(row, step) ? { learning: toBackupLearning(row, step) } : {}),
  }));
}

function cardFields(row: CardRow) {
  return {
    sourceText: row.source_text,
    destinationText: row.destination_text,
    exampleText: row.example_text ?? '',
    timesShown: row.times_shown,
    timesCorrect: row.times_correct,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

type ReviewRow = {
  reviewed_at: number;
  day: string;
  correct: number;
  mode: BackupReview['mode'];
  direction: BackupReview['direction'];
  duration_ms: number;
  archived: number;
  source_text: string | null;
  destination_text: string | null;
};

const REVIEW_COLUMNS = `r.reviewed_at, r.day, r.correct, r.mode, r.direction, r.duration_ms,
            r.archived, c.source_text, c.destination_text
       FROM reviews r
       LEFT JOIN cards c ON c.id = r.card_id`;

function toBackupReview(row: ReviewRow): BackupReview {
  return {
    ...(row.source_text !== null && row.destination_text !== null
      ? { sourceText: row.source_text, destinationText: row.destination_text }
      : {}),
    at: row.reviewed_at,
    day: row.day,
    correct: row.correct === 1,
    mode: row.mode,
    direction: row.direction,
    durationMs: row.duration_ms,
    archived: row.archived === 1,
  };
}

/** A pair's answer history, oldest first. */
async function readDeckHistory(db: SQLiteDatabase, deckId: string): Promise<BackupReview[]> {
  const rows = await db.getAllAsync<ReviewRow>(
    `SELECT ${REVIEW_COLUMNS} WHERE r.deck_id = ? ORDER BY r.reviewed_at, r.id`,
    deckId
  );
  return rows.map(toBackupReview);
}

/** Answers from pairs that no longer exist. */
async function readOtherHistory(db: SQLiteDatabase): Promise<BackupReview[]> {
  const rows = await db.getAllAsync<ReviewRow>(
    `SELECT ${REVIEW_COLUMNS}
      WHERE r.deck_id NOT IN (SELECT id FROM decks)
      ORDER BY r.reviewed_at, r.id`
  );
  return rows.map((row) => toBackupReview({ ...row, source_text: null, destination_text: null }));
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

/** The JSON backup text of every pair, or only `deck` when given. */
export async function buildBackupJson(
  db: SQLiteDatabase,
  deck?: Deck,
  now = new Date()
): Promise<ExportResult & { text: string }> {
  const decks = deck ? [deck] : await listDecks(db);
  const backupDecks: BackupDeck[] = [];
  for (const item of decks) {
    backupDecks.push({
      sourceLanguage: item.sourceLanguage,
      destinationLanguage: item.destinationLanguage,
      questionDirection: item.questionDirection,
      cards: await readDeckCards(db, item.id),
      history: await readDeckHistory(db, item.id),
    });
  }
  // A full backup also keeps answers of deleted pairs (study days count).
  const otherHistory = deck ? [] : await readOtherHistory(db);
  return {
    text: serializeBackup(backupDecks, now, otherHistory),
    deckCount: backupDecks.length,
    cardCount: backupDecks.reduce((sum, d) => sum + d.cards.length, 0),
  };
}

/** Shares a JSON backup of every pair, or only `deck` when given. */
export async function exportJson(db: SQLiteDatabase, deck?: Deck): Promise<ExportResult> {
  const { text, deckCount, cardCount } = await buildBackupJson(db, deck);
  const name = deck
    ? `canal-study-${fileSafe(deck.sourceLanguage)}-${fileSafe(deck.destinationLanguage)}-${dateStamp()}.json`
    : `canal-study-backup-${dateStamp()}.json`;
  await shareText(name, text, 'application/json', 'Export Canal Study cards');
  return { deckCount, cardCount };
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
  /** Answers added to the study history (JSON backups). */
  historyAdded: number;
  /** Answers already in the history. */
  historySkipped: number;
};

/**
 * Adds history entries, skipping answers already recorded (same moment,
 * result, mode and direction). Cards are matched by word and translation;
 * entries for cards that are gone keep only the pair. Returns [added, skipped].
 */
async function addHistory(
  db: SQLiteDatabase,
  deckId: string,
  history: BackupReview[],
  seen: Set<string>
): Promise<[number, number]> {
  if (history.length === 0) return [0, 0];
  const cardIds = new Map<string, string>();
  if (deckId) {
    const rows = await db.getAllAsync<{ id: string; source_text: string; destination_text: string }>(
      `SELECT id, source_text, destination_text FROM cards WHERE deck_id = ?`,
      deckId
    );
    for (const row of rows) cardIds.set(duplicateKey(row.source_text, row.destination_text), row.id);
  }
  let added = 0;
  let skipped = 0;
  for (const review of history) {
    const cardId =
      review.sourceText && review.destinationText
        ? cardIds.get(duplicateKey(review.sourceText, review.destinationText)) ?? ''
        : '';
    const key = reviewKey(review.at, review.correct, review.mode, review.direction);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    await db.runAsync(
      `INSERT INTO reviews
         (card_id, deck_id, reviewed_at, day, correct, mode, direction, duration_ms, archived)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      cardId,
      deckId,
      review.at,
      review.day,
      review.correct ? 1 : 0,
      review.mode,
      review.direction,
      review.durationMs,
      review.archived ? 1 : 0
    );
    added += 1;
  }
  return [added, skipped];
}

async function existingReviewKeys(db: SQLiteDatabase): Promise<Set<string>> {
  const rows = await db.getAllAsync<{
    reviewed_at: number;
    correct: number;
    mode: string;
    direction: string;
  }>(`SELECT reviewed_at, correct, mode, direction FROM reviews`);
  return new Set(rows.map((r) => reviewKey(r.reviewed_at, r.correct === 1, r.mode, r.direction)));
}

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
  let step: number | undefined;
  for (const card of cards) {
    const key = duplicateKey(card.sourceText, card.destinationText);
    if (seen.has(key)) {
      skipped += 1;
      continue;
    }
    seen.add(key);
    const createdAt = card.createdAt ?? now;
    const cardId = createCardId();
    await db.runAsync(
      `INSERT INTO cards (
        id, deck_id, source_text, destination_text, example_text,
        times_shown, times_correct, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      cardId,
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
    if (card.learning) {
      // Due-in counts are relative, so they fit this phone's answer count.
      step ??= (await getDeckStep(db, deckId)).step;
      const l = card.learning;
      await saveProgress(db, deckId, {
        cardId,
        stage: l.stage,
        streak: l.streak,
        dueStep: l.dueIn === null ? null : step + l.dueIn,
        level: l.level,
        dueAt: l.dueAt,
      });
    }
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
      historyAdded: 0,
      historySkipped: 0,
    };
    await db.withExclusiveTransactionAsync(async (txn) => {
      const seenReviews = await existingReviewKeys(txn);
      const countHistory = ([added, skipped]: [number, number]) => {
        result.historyAdded += added;
        result.historySkipped += skipped;
      };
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
          // A new pair takes the backup's direction; existing pairs keep theirs.
          if (item.questionDirection !== 'mix') {
            await setQuestionDirection(txn, deck.id, item.questionDirection);
            deck = { ...deck, questionDirection: item.questionDirection };
          }
          byName.set(key, deck);
          result.createdDecks.push(`${deck.sourceLanguage} → ${deck.destinationLanguage}`);
        }
        const [added, skipped] = await addCards(txn, deck.id, item.cards);
        result.added += added;
        result.skipped += skipped;
        countHistory(await addHistory(txn, deck.id, item.history, seenReviews));
      }
      countHistory(await addHistory(txn, '', parsed.otherHistory, seenReviews));
      // Imported cards follow this phone's "archive after N correct" setting.
      const { archiveAfterCorrect } = await getSettings(txn);
      await reconcileArchiveStatuses(txn, archiveAfterCorrect);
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
    historyAdded: 0,
    historySkipped: 0,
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
