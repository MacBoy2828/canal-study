import type { Deck, Flashcard, StudyMode } from '@/src/db/types';
import { isRtlContent } from '@/src/i18n/rtl';
import { pickStudyMode } from '@/src/study/questionDirection';
import { pickStudyFormat, type ModeWeights, type StudyFormat } from '@/src/study/studyFormat';

export type StudyPrompt = {
  /** Unique per draw, so the UI resets even when the same card comes back. */
  drawId: number;
  card: Flashcard;
  mode: StudyMode;
  format: StudyFormat;
  prompt: string;
  answer: string;
  promptLabel: string;
  answerLabel: string;
  example: string;
  /** Shuffled options for multiple-choice prompts. */
  options?: string[];
  /** Right-to-left scripts (Persian, Arabic, Hebrew) need RTL layout. */
  promptRtl: boolean;
  answerRtl: boolean;
};

function shuffle<T>(items: T[], random: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function uniqueAnswers(values: string[], correct: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = trimmed.toLocaleLowerCase();
    if (key === correct.trim().toLocaleLowerCase()) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function buildPrompt(
  drawId: number,
  card: Flashcard,
  mode: StudyMode,
  deck: Deck,
  pool: Flashcard[],
  weights: ModeWeights,
  random: () => number = Math.random
): StudyPrompt {
  const base =
    mode === 'source-to-dest'
      ? {
          prompt: card.sourceText,
          answer: card.destinationText,
          promptLabel: deck.sourceLanguage,
          answerLabel: deck.destinationLanguage,
        }
      : {
          prompt: card.destinationText,
          answer: card.sourceText,
          promptLabel: deck.destinationLanguage,
          answerLabel: deck.sourceLanguage,
        };
  const example = card.exampleText;
  const direction = {
    promptRtl: isRtlContent(base.prompt, base.promptLabel),
    answerRtl: isRtlContent(base.answer, base.answerLabel),
  };

  const distractorPool = uniqueAnswers(
    pool.map((item) =>
      mode === 'source-to-dest' ? item.destinationText : item.sourceText
    ),
    base.answer
  );

  const format = pickStudyFormat(weights, distractorPool.length >= 3, random);

  if (format === 'choice') {
    const distractors = shuffle(distractorPool, random).slice(0, 3);
    return {
      drawId,
      card,
      mode,
      format,
      ...base,
      ...direction,
      example,
      options: shuffle([base.answer, ...distractors], random),
    };
  }

  return {
    drawId,
    card,
    mode,
    format,
    ...base,
    ...direction,
    example,
  };
}

/**
 * The prompt for a card, asking the side chosen for the pair ("Dutch →
 * Persian", "Persian → Dutch" or a mix). Every format (flashcard, multiple
 * choice, typed answer) and the hard-words review go through here.
 */
export function drawPrompt(
  drawId: number,
  card: Flashcard,
  deck: Deck,
  pool: Flashcard[],
  weights: ModeWeights,
  random: () => number = Math.random
): StudyPrompt {
  const mode = pickStudyMode(deck.questionDirection, random);
  return buildPrompt(drawId, card, mode, deck, pool, weights, random);
}
