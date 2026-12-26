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
