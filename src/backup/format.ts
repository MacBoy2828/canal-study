/**
 * File formats for exporting and importing cards.
 *
 * Pure functions only (no database or file access) so they are easy to test.
 *
 * - JSON: a full backup. Every language pair with all of its cards,
 *   including archived ones, their counters and dates, and the answer
 *   history and each card's place in the learning group (both optional,
 *   so older app versions can still read the cards, and older backups
 *   still import).
 * - CSV: one pair's words as `source,translation,example` rows.
 */

import { sanitizeQuestionDirection, type QuestionDirection } from '@/src/study/questionDirection';

export const BACKUP_APP_ID = 'canal-study';
export const BACKUP_FORMAT_VERSION = 1;

/** One answer from the study history. */
export type BackupReview = {
  /** The card answered; left out when that card was deleted. */
  sourceText?: string;
  destinationText?: string;
  /** Milliseconds since 1970. */
  at: number;
  /** Local day it was given ("YYYY-MM-DD"), as streaks count it. */
  day: string;
  correct: boolean;
  mode: 'flashcard' | 'choice' | 'typed';
  direction: 'source-to-dest' | 'dest-to-source';
  durationMs: number;
  /** This answer moved the card to the Archive. */
  archived: boolean;
};

/** A card's place in the learning group; absent = waiting. */
export type BackupLearning = {
  stage: 'learning' | 'learned';
  streak: number;
  /** Learning: answers in the pair until it is asked again; null = not asked yet. */
  dueIn: number | null;
  /** Learned: review interval index. */
  level: number;
  /** Learned: when the review is due (ms since 1970). */
  dueAt: number | null;
};

export type BackupCard = {
  sourceText: string;
  destinationText: string;
  exampleText: string;
  timesShown: number;
  timesCorrect: number;
  status: 'active' | 'archived';
  createdAt: number;
  updatedAt: number;
  learning?: BackupLearning;
};

export type BackupDeck = {
  sourceLanguage: string;
  destinationLanguage: string;
  /** Which side Study asks; absent in older backups (= mix). */
  questionDirection?: QuestionDirection;
  cards: BackupCard[];
  history?: BackupReview[];
};

export type BackupFile = {
  app: typeof BACKUP_APP_ID;
  format: typeof BACKUP_FORMAT_VERSION;
  exportedAt: string;
  decks: BackupDeck[];
  /** Answers from pairs that were deleted (they still count for streaks). */
  otherHistory?: BackupReview[];
};

/** A card read from a file, before it is added to a pair. */
export type ImportCard = {
  sourceText: string;
  destinationText: string;
  exampleText: string;
  /** Present for JSON backups; CSV rows start fresh. */
  timesShown?: number;
  timesCorrect?: number;
  status?: 'active' | 'archived';
  createdAt?: number;
  updatedAt?: number;
  learning?: BackupLearning;
};

export class ImportFormatError extends Error {}

/**
 * Two cards in the same pair are duplicates when their word and translation
 * match, ignoring upper/lower case and surrounding spaces.
 */
export function duplicateKey(sourceText: string, destinationText: string): string {
  return `${sourceText.trim().toLocaleLowerCase()}\u0000${destinationText
    .trim()
    .toLocaleLowerCase()}`;
}

export function deckKey(sourceLanguage: string, destinationLanguage: string): string {
  return duplicateKey(sourceLanguage, destinationLanguage);
}

// ---------------------------------------------------------------- JSON

export function serializeBackup(
  decks: BackupDeck[],
  now = new Date(),
  otherHistory: BackupReview[] = []
): string {
  const file: BackupFile = {
    app: BACKUP_APP_ID,
    format: BACKUP_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    decks,
    ...(otherHistory.length > 0 ? { otherHistory } : {}),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

function asText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function asTime(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.floor(value)
    : undefined;
}

const MAX_REVIEW_LEVEL = 3;

/** A card's learning state from a file, or undefined (waiting) when unusable. */
export function parseLearning(raw: unknown): BackupLearning | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (r.stage !== 'learning' && r.stage !== 'learned') return undefined;
  const level = Math.min(asCount(r.level), MAX_REVIEW_LEVEL);
  if (r.stage === 'learned') {
    return { stage: 'learned', streak: asCount(r.streak), dueIn: null, level, dueAt: asTime(r.dueAt) ?? 0 };
  }
  const dueIn =
    typeof r.dueIn === 'number' && Number.isFinite(r.dueIn)
      ? Math.max(0, Math.min(1000, Math.floor(r.dueIn)))
      : null;
  return { stage: 'learning', streak: Math.min(asCount(r.streak), 2), dueIn, level: 0, dueAt: null };
}

export type ParsedBackup = {
  decks: {
    sourceLanguage: string;
    destinationLanguage: string;
    questionDirection: QuestionDirection;
    cards: ImportCard[];
    history: BackupReview[];
  }[];
  otherHistory: BackupReview[];
  /** Cards missing a word or a translation. */
  invalid: number;
  /** History entries that could not be read. */
  invalidHistory: number;
};

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MODES = ['flashcard', 'choice', 'typed'] as const;
const MAX_DURATION_MS = 60_000;

function localDay(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A history entry from a file, or null when it has no usable time. */
export function parseReview(raw: unknown): BackupReview | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const at = asTime(r.at);
  if (at === undefined) return null;
  const sourceText = asText(r.sourceText);
  const destinationText = asText(r.destinationText);
  const day = typeof r.day === 'string' && DAY_PATTERN.test(r.day) ? r.day : localDay(at);
  return {
    ...(sourceText && destinationText ? { sourceText, destinationText } : {}),
    at,
    day,
    correct: r.correct === true || r.correct === 1,
    mode: MODES.includes(r.mode as never) ? (r.mode as BackupReview['mode']) : 'flashcard',
    direction: r.direction === 'dest-to-source' ? 'dest-to-source' : 'source-to-dest',
    durationMs: Math.min(asCount(r.durationMs), MAX_DURATION_MS),
    archived: r.archived === true || r.archived === 1,
  };
}

function parseHistory(raw: unknown): { history: BackupReview[]; invalid: number } {
  if (!Array.isArray(raw)) return { history: [], invalid: 0 };
  const history: BackupReview[] = [];
  let invalid = 0;
  for (const item of raw) {
    const review = parseReview(item);
    if (review) history.push(review);
    else invalid += 1;
  }
  return { history, invalid };
}

/**
 * Two history entries are the same answer when these match. Pair and card
 * ids are left out on purpose: answers of deleted cards or pairs come back
 * from a backup without them. One person never gives two answers in the
 * same millisecond.
 */
export function reviewKey(
  at: number,
  correct: boolean,
  mode: string,
  direction: string
): string {
  return `${at}|${correct ? 1 : 0}|${mode}|${direction}`;
}

export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(stripBom(text));
  } catch {
    throw new ImportFormatError('This file is not valid JSON.');
  }
  if (
    !data ||
    typeof data !== 'object' ||
    (data as { app?: unknown }).app !== BACKUP_APP_ID ||
    !Array.isArray((data as { decks?: unknown }).decks)
  ) {
    throw new ImportFormatError('This JSON file is not a Canal Study backup.');
  }
  const format = (data as { format?: unknown }).format;
  if (typeof format === 'number' && format > BACKUP_FORMAT_VERSION) {
    throw new ImportFormatError(
      'This backup was made by a newer version of Canal Study. Update the app first.'
    );
  }

  let invalid = 0;
  let invalidHistory = 0;
  const decks: ParsedBackup['decks'] = [];
  for (const rawDeck of (data as { decks: unknown[] }).decks) {
    if (!rawDeck || typeof rawDeck !== 'object') continue;
    const deck = rawDeck as Record<string, unknown>;
    const sourceLanguage = asText(deck.sourceLanguage);
    const destinationLanguage = asText(deck.destinationLanguage);
    const rawCards = Array.isArray(deck.cards) ? deck.cards : [];
    const history = parseHistory(deck.history);
    if (!sourceLanguage || !destinationLanguage) {
      invalid += rawCards.length;
      invalidHistory += history.history.length + history.invalid;
      continue;
    }
    invalidHistory += history.invalid;
    const cards: ImportCard[] = [];
    for (const rawCard of rawCards) {
      const card = (rawCard ?? {}) as Record<string, unknown>;
      const sourceText = asText(card.sourceText);
      const destinationText = asText(card.destinationText);
      if (!sourceText || !destinationText) {
        invalid += 1;
        continue;
      }
      const timesShown = asCount(card.timesShown);
      cards.push({
        sourceText,
        destinationText,
        exampleText: asText(card.exampleText),
        timesShown,
        timesCorrect: Math.min(asCount(card.timesCorrect), timesShown),
        status: card.status === 'archived' ? 'archived' : 'active',
        createdAt: asTime(card.createdAt),
        updatedAt: asTime(card.updatedAt),
        ...(parseLearning(card.learning) ? { learning: parseLearning(card.learning) } : {}),
      });
    }
    decks.push({
      sourceLanguage,
      destinationLanguage,
      questionDirection: sanitizeQuestionDirection(deck.questionDirection),
      cards,
      history: history.history,
    });
  }
  const other = parseHistory((data as { otherHistory?: unknown }).otherHistory);
  invalidHistory += other.invalid;
  return { decks, otherHistory: other.history, invalid, invalidHistory };
}

// ---------------------------------------------------------------- CSV

const BOM = '\uFEFF';

function stripBom(text: string): string {
  return text.startsWith(BOM) ? text.slice(1) : text;
}

function csvField(value: string): string {
  return /[",\r\n]/.test(value) || value !== value.trim()
    ? `"${value.replace(/"/g, '""')}"`
    : value;
}

/**
 * CSV with a header row. Starts with a byte-order mark so spreadsheet apps
 * read non-Latin text (such as Persian) as UTF-8.
 */
export function serializeCsv(
  cards: Pick<ImportCard, 'sourceText' | 'destinationText' | 'exampleText'>[]
): string {
  const lines = [['source', 'translation', 'example']];
  for (const card of cards) {
    lines.push([card.sourceText, card.destinationText, card.exampleText]);
  }
  return BOM + lines.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

/** Picks the delimiter used in the first line: comma, semicolon or tab. */
function detectDelimiter(text: string): string {
  let inQuotes = false;
  const counts: Record<string, number> = { ',': 0, ';': 0, '\t': 0 };
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch in counts) counts[ch] += 1;
  }
  if (counts[','] > 0) return ',';
  if (counts[';'] > 0) return ';';
  if (counts['\t'] > 0) return '\t';
  return ',';
}

/** RFC 4180 rows: quoted fields may hold delimiters, quotes and line breaks. */
export function parseCsvRows(input: string): string[][] {
  const text = stripBom(input);
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.trim() === '') {
      field = '';
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (inQuotes) {
    throw new ImportFormatError('The CSV file has a quote that is never closed.');
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

const HEADER_SOURCE = new Set(['source', 'word', 'front', 'term']);
const HEADER_DESTINATION = new Set(['translation', 'destination', 'back', 'meaning', 'definition']);

function isHeaderRow(row: string[]): boolean {
  const first = (row[0] ?? '').trim().toLocaleLowerCase();
  const second = (row[1] ?? '').trim().toLocaleLowerCase();
  return HEADER_SOURCE.has(first) && HEADER_DESTINATION.has(second);
}

export type ParsedCsv = {
  cards: ImportCard[];
  /** Rows missing a word or a translation. */
  invalid: number;
};

/** Columns: source, translation, example (optional). The header row is optional. */
export function parseCsv(text: string): ParsedCsv {
  const rows = parseCsvRows(text);
  const body = rows.length > 0 && isHeaderRow(rows[0]) ? rows.slice(1) : rows;
  const cards: ImportCard[] = [];
  let invalid = 0;
  for (const row of body) {
    const sourceText = (row[0] ?? '').trim();
    const destinationText = (row[1] ?? '').trim();
    if (!sourceText || !destinationText) {
      invalid += 1;
      continue;
    }
    cards.push({ sourceText, destinationText, exampleText: (row[2] ?? '').trim() });
  }
  return { cards, invalid };
}

/** JSON when the name says so or the content looks like an object. */
export function looksLikeJson(fileName: string, text: string): boolean {
  if (/\.json$/i.test(fileName)) return true;
  if (/\.(csv|tsv|txt)$/i.test(fileName)) return false;
  return stripBom(text).trimStart().startsWith('{');
}
