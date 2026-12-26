import type { Deck, StudyMode } from '@/src/db/types';

/**
 * Which side of a card is asked, saved per language pair: only the source
 * word, only the translation, or a mix of both (the default).
 */
export type QuestionDirection = 'mix' | StudyMode;

export const QUESTION_DIRECTIONS: readonly QuestionDirection[] = [
  'source-to-dest',
  'dest-to-source',
  'mix',
];

export const DEFAULT_QUESTION_DIRECTION: QuestionDirection = 'mix';

export function sanitizeQuestionDirection(value: unknown): QuestionDirection {
  return QUESTION_DIRECTIONS.includes(value as QuestionDirection)
    ? (value as QuestionDirection)
    : DEFAULT_QUESTION_DIRECTION;
}

/** The side asked for the next card. */
export function pickStudyMode(
  direction: QuestionDirection,
  random: () => number = Math.random
): StudyMode {
  if (direction !== 'mix') return direction;
  return random() < 0.5 ? 'source-to-dest' : 'dest-to-source';
}

/** "Dutch → Persian", "Persian → Dutch" or "Mix", with the pair's own names. */
export function directionLabel(
  deck: Pick<Deck, 'sourceLanguage' | 'destinationLanguage'>,
  direction: QuestionDirection
): string {
  if (direction === 'source-to-dest') return `${deck.sourceLanguage} → ${deck.destinationLanguage}`;
  if (direction === 'dest-to-source') return `${deck.destinationLanguage} → ${deck.sourceLanguage}`;
  return 'Mix';
}

/** Codes for common language names; others use their first 3 letters. */
const LANGUAGE_CODES: Record<string, string> = {
  dutch: 'NL', nederlands: 'NL', persian: 'FA', farsi: 'FA', 'فارسی': 'FA',
  english: 'EN', german: 'DE', deutsch: 'DE', french: 'FR', spanish: 'ES',
  italian: 'IT', portuguese: 'PT', arabic: 'AR', turkish: 'TR', russian: 'RU',
  chinese: 'ZH', japanese: 'JA', korean: 'KO', polish: 'PL', swedish: 'SV',
  danish: 'DA', norwegian: 'NO', finnish: 'FI', greek: 'EL', hebrew: 'HE',
  hindi: 'HI', urdu: 'UR', ukrainian: 'UK', romanian: 'RO', czech: 'CS',
};

export function languageCode(name: string): string {
  const key = name.trim().toLocaleLowerCase();
  return LANGUAGE_CODES[key] ?? (Array.from(name.trim()).slice(0, 3).join('').toLocaleUpperCase() || '?');
}

/** A label short enough for the Study pill: "NL → FA", "FA → NL" or "Mix". */
export function shortDirectionLabel(
  deck: Pick<Deck, 'sourceLanguage' | 'destinationLanguage'>,
  direction: QuestionDirection
): string {
  const from = languageCode(deck.sourceLanguage);
  const to = languageCode(deck.destinationLanguage);
  if (direction === 'source-to-dest') return `${from} → ${to}`;
  if (direction === 'dest-to-source') return `${to} → ${from}`;
  return 'Mix';
}

/** A longer description, for the picker. */
export function directionHint(
  deck: Pick<Deck, 'sourceLanguage' | 'destinationLanguage'>,
  direction: QuestionDirection
): string {
  if (direction === 'source-to-dest') {
    return `See the ${deck.sourceLanguage} word, answer in ${deck.destinationLanguage}`;
  }
  if (direction === 'dest-to-source') {
    return `See the ${deck.destinationLanguage} word, answer in ${deck.sourceLanguage}`;
  }
  return 'Both directions, at random';
}
