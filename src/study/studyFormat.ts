/** How a study prompt is asked. */
export type StudyFormat = 'flashcard' | 'choice' | 'typed';

export const STUDY_FORMATS: readonly StudyFormat[] = ['flashcard', 'choice', 'typed'];

/** Relative weight of each format; 0 turns a format off. */
export type ModeWeights = Record<StudyFormat, number>;

export const MODE_WEIGHT_MAX = 10;

/** Keeps the earlier 3 : 1 flashcard/choice mix and adds typed answers. */
export const DEFAULT_MODE_WEIGHTS: ModeWeights = {
  flashcard: 3,
  choice: 1,
  typed: 1,
};

export function clampModeWeight(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MODE_WEIGHT_MAX, Math.round(value)));
}

/** Clamps every weight; if all are 0, falls back to the defaults. */
export function sanitizeModeWeights(weights: Partial<ModeWeights>): ModeWeights {
  const clean: ModeWeights = {
    flashcard: clampModeWeight(weights.flashcard ?? DEFAULT_MODE_WEIGHTS.flashcard),
    choice: clampModeWeight(weights.choice ?? DEFAULT_MODE_WEIGHTS.choice),
    typed: clampModeWeight(weights.typed ?? DEFAULT_MODE_WEIGHTS.typed),
  };
  return clean.flashcard + clean.choice + clean.typed > 0 ? clean : { ...DEFAULT_MODE_WEIGHTS };
}

/** Share of prompts for each format, as whole percentages. */
export function modeShares(weights: ModeWeights): ModeWeights {
  const total = weights.flashcard + weights.choice + weights.typed;
  if (total <= 0) return { flashcard: 0, choice: 0, typed: 0 };
  return {
    flashcard: Math.round((weights.flashcard / total) * 100),
    choice: Math.round((weights.choice / total) * 100),
    typed: Math.round((weights.typed / total) * 100),
  };
}

/**
 * Picks a format by weight. Multiple choice needs enough other answers for
 * wrong options; when it is not possible its share goes to the other
 * formats, and flashcards are the last resort.
 */
export function pickStudyFormat(
  weights: ModeWeights,
  choicePossible: boolean,
  random: () => number = Math.random
): StudyFormat {
  const options = STUDY_FORMATS.filter(
    (format) => weights[format] > 0 && (format !== 'choice' || choicePossible)
  );
  if (options.length === 0) return 'flashcard';
  const total = options.reduce((sum, format) => sum + weights[format], 0);
  let roll = random() * total;
  for (const format of options) {
    roll -= weights[format];
    if (roll < 0) return format;
  }
  return options[options.length - 1];
}
