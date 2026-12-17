import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import * as cardsDb from '@/src/db/cards';
import type { Deck, Flashcard, StudyMode } from '@/src/db/types';
import { useDecks } from '@/src/hooks/useDecks';
import { isRtlContent } from '@/src/i18n/rtl';
import { compareAnswer, type AnswerComparison } from '@/src/study/compareAnswer';
import { GradeGuard } from '@/src/study/gradeGuard';
import { selectNextCard } from '@/src/study/selectNextCard';
import {
  pickStudyFormat,
  type ModeWeights,
  type StudyFormat,
} from '@/src/study/studyFormat';

export type { StudyFormat } from '@/src/study/studyFormat';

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

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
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

function buildPrompt(
  drawId: number,
  card: Flashcard,
  mode: StudyMode,
  deck: Deck,
  pool: Flashcard[],
  weights: ModeWeights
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

  const format = pickStudyFormat(weights, distractorPool.length >= 3);

  if (format === 'choice') {
    const distractors = shuffle(distractorPool).slice(0, 3);
    return {
      drawId,
      card,
      mode,
      format,
      ...base,
      ...direction,
      example,
      options: shuffle([base.answer, ...distractors]),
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

export function useStudySession() {
  const db = useSQLiteContext();
  const { activeDeck, archiveAfterCorrect, select, decks, modeWeights } = useDecks();
  const [pool, setPool] = useState<Flashcard[]>([]);
  const [current, setCurrent] = useState<StudyPrompt | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState<string | null>(null);
  // Read through a ref so changing the setting does not redraw the current card.
  const modeWeightsRef = useRef(modeWeights);
  modeWeightsRef.current = modeWeights;
  const [loading, setLoading] = useState(true);
  const recentCardIdsRef = useRef<string[]>([]);
  const drawCounterRef = useRef(0);
  const gradeGuardRef = useRef(new GradeGuard());

  const drawNext = useCallback((cards: Flashcard[], deck: Deck | null) => {
    if (!deck || cards.length === 0) {
      setCurrent(null);
      setRevealed(false);
      setPickedOption(null);
      setTypedAnswer(null);
      return;
    }
    const card = selectNextCard(cards, recentCardIdsRef.current);
    if (!card) {
      setCurrent(null);
      setRevealed(false);
      setPickedOption(null);
      setTypedAnswer(null);
      return;
    }
    recentCardIdsRef.current = [
      ...recentCardIdsRef.current,
      card.id,
    ].slice(-8);
    const mode: StudyMode =
      Math.random() < 0.5 ? 'source-to-dest' : 'dest-to-source';
    setCurrent(
      buildPrompt(
        ++drawCounterRef.current,
        card,
        mode,
        deck,
        cards,
        modeWeightsRef.current
      )
    );
    setRevealed(false);
    setPickedOption(null);
    setTypedAnswer(null);
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      if (!activeDeck) {
        setPool([]);
        setCurrent(null);
        return;
      }

      const cards = await cardsDb.listCards(db, activeDeck.id, 'active');
      setPool(cards);
      drawNext(cards, activeDeck);
    } finally {
      setLoading(false);
    }
  }, [activeDeck, db, drawNext]);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  useEffect(() => {
    recentCardIdsRef.current = [];
    void refresh();
  }, [activeDeck?.id, refresh]);

  const reveal = useCallback(() => {
    setRevealed(true);
  }, []);

  const grade = useCallback(
    async (correct: boolean) => {
      if (!current || !activeDeck) return;
      // One grade per drawn card: ignore double taps and swipe + tap.
      if (!gradeGuardRef.current.begin(current.drawId)) return;
      try {
        await cardsDb.gradeCard(db, current.card.id, correct, archiveAfterCorrect);
      } catch (err) {
        gradeGuardRef.current.release(current.drawId);
        throw err;
      }
      const cards = await cardsDb.listCards(db, activeDeck.id, 'active');
      setPool(cards);
      drawNext(cards, activeDeck);
    },
    [activeDeck, current, db, archiveAfterCorrect, drawNext]
  );

  const answerChoice = useCallback((option: string) => {
    if (!current || current.format !== 'choice' || revealed) return;
    setPickedOption(option);
    setRevealed(true);
  }, [current, revealed]);

  const confirmChoice = useCallback(async () => {
    if (!current || current.format !== 'choice' || !pickedOption) return;
    const correct =
      pickedOption.trim().toLocaleLowerCase() ===
      current.answer.trim().toLocaleLowerCase();
    // Wrong picks must grade as incorrect so timesCorrect does not rise.
    await grade(correct);
  }, [current, grade, pickedOption]);

  /** Checks a typed answer and reveals the comparison. */
  const submitTyped = useCallback(
    (text: string) => {
      if (!current || current.format !== 'typed' || revealed) return;
      setTypedAnswer(text);
      setRevealed(true);
    },
    [current, revealed]
  );

  const typedComparison = useMemo<AnswerComparison | null>(() => {
    if (!current || current.format !== 'typed' || typedAnswer === null) return null;
    return compareAnswer(typedAnswer, current.answer);
  }, [current, typedAnswer]);

  const progressLabel = useMemo(() => {
    if (!current) return '';
    return `✓ ${current.card.timesCorrect} / ${archiveAfterCorrect}`;
  }, [current, archiveAfterCorrect]);

  return {
    current,
    revealed,
    loading,
    poolSize: pool.length,
    archiveAfterCorrect,
    progressLabel,
    activeDeck,
    decks,
    select,
    reveal,
    grade,
    answerChoice,
    confirmChoice,
    pickedOption,
    submitTyped,
    typedAnswer,
    typedComparison,
    refresh,
  };
}
