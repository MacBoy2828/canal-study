import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import * as cardsDb from '@/src/db/cards';
import { loadQueue, pickFromQueue, type QueueSnapshot } from '@/src/db/learning';
import { claimNewMilestones, getMilestoneStats } from '@/src/db/milestones';
import { getDayTotals, getStudyDays } from '@/src/db/progress';
import type { Deck, Flashcard, StudyMode } from '@/src/db/types';
import { answerHaptic } from '@/src/feedback/haptics';
import { useDecks } from '@/src/hooks/useDecks';
import { refreshStudyReminder } from '@/src/reminders/refreshStudyReminder';
import { useStudyFocus } from '@/src/hooks/useStudyFocus';
import { isRtlContent } from '@/src/i18n/rtl';
import { compareAnswer, type AnswerComparison } from '@/src/study/compareAnswer';
import {
  nextFocusCard,
  recordFocusAnswer,
  startFocusRun,
  type FocusRun,
} from '@/src/study/focusRun';
import { justReachedGoal } from '@/src/study/dailyGoal';
import { dayKey } from '@/src/study/days';
import { GradeGuard } from '@/src/study/gradeGuard';
import { emptyDay, type DayTotals } from '@/src/study/progress';
import { canKeepCard, deckKey } from '@/src/study/keepPrompt';
import type { Milestone } from '@/src/study/milestones';
import type { QueueCounts } from '@/src/study/learningQueue';
import { computeStreak, type Streak } from '@/src/study/streak';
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

/** Shown once when today's answers reach the daily goal. */
export type GoalSummary = {
  today: DayTotals;
  goal: number;
  streak: Streak;
};

export function useStudySession() {
  const db = useSQLiteContext();
  const {
    activeDeck,
    archiveAfterCorrect,
    select,
    decks,
    modeWeights,
    dailyGoal,
    learningGroupPercent,
  } = useDecks();
  const groupPercentRef = useRef(learningGroupPercent);
  groupPercentRef.current = learningGroupPercent;
  /** Learning / waiting / learned counts of the loaded pair. */
  const [counts, setCounts] = useState<QueueCounts | null>(null);
  /** Answers given today (all pairs), for the daily goal. */
  const [today, setToday] = useState<DayTotals>(() => emptyDay(dayKey(new Date())));
  const todayRef = useRef(today);
  const todayLoadedRef = useRef(false);
  const loadToday = useCallback(async () => {
    const day = dayKey(new Date());
    const rows = await getDayTotals(db, day);
    const totals = rows.find((row) => row.day === day) ?? emptyDay(day);
    todayRef.current = totals;
    todayLoadedRef.current = true;
    setToday(totals);
    return totals;
  }, [db]);
  const [goalSummary, setGoalSummary] = useState<GoalSummary | null>(null);
  const dismissGoalSummary = useCallback(() => setGoalSummary(null), []);
  /** Badges earned with the last answer, not shown yet. */
  const [newBadges, setNewBadges] = useState<Milestone[]>([]);
  const dismissBadges = useCallback(() => setNewBadges([]), []);
  const { focus, end: endFocus } = useStudyFocus();
  /** A short run over a fixed list of cards (e.g. hardest words), if any. */
  const focusRunRef = useRef<FocusRun | null>(null);
  const [focusRun, setFocusRunState] = useState<FocusRun | null>(null);
  const setFocusRun = useCallback((run: FocusRun | null) => {
    focusRunRef.current = run;
    setFocusRunState(run);
  }, []);
  const [pool, setPool] = useState<Flashcard[]>([]);
  const [current, setCurrent] = useState<StudyPrompt | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [pickedOption, setPickedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState<string | null>(null);
  // Read through a ref so changing the setting does not redraw the current card.
  const modeWeightsRef = useRef(modeWeights);
  modeWeightsRef.current = modeWeights;
  const [loading, setLoading] = useState(true);
  const drawCounterRef = useRef(0);
  const gradeGuardRef = useRef(new GradeGuard());
  /** When the current card appeared, for "time studied". */
  const shownAtRef = useRef(0);
  // Latest values for the async loader, without re-creating it each render.
  const activeDeckRef = useRef(activeDeck);
  activeDeckRef.current = activeDeck;
  const currentRef = useRef(current);
  currentRef.current = current;
  /** The pair (id + names) whose cards are loaded and shown. */
  const loadedDeckKeyRef = useRef<string | null>(null);
  const loadedDeckIdRef = useRef<string | null>(null);
  const syncRunningRef = useRef(false);
  const syncAgainRef = useRef(false);

  /** Loads the pair's cards and learning group (filling open places). */
  const loadPool = useCallback(
    async (deckId: string): Promise<QueueSnapshot> => {
      const snapshot = await loadQueue(db, deckId, groupPercentRef.current);
      setPool(snapshot.cards);
      setCounts(snapshot.counts);
      return snapshot;
    },
    [db]
  );

  const drawNext = useCallback((snapshot: QueueSnapshot | null, deck: Deck | null) => {
    const cards = snapshot?.cards ?? [];
    if (!deck || !snapshot || cards.length === 0) {
      setCurrent(null);
      setRevealed(false);
      setPickedOption(null);
      setTypedAnswer(null);
      return;
    }
    const run = focusRunRef.current;
    let card: Flashcard | null;
    if (run && run.deckId !== deck.id) {
      // The run's pair is not loaded (yet): wait for it.
      card = null;
    } else if (run && !run.done) {
      const next = nextFocusCard(run, new Set(cards.map((item) => item.id)));
      setFocusRun(next.run);
      card = next.cardId ? cards.find((item) => item.id === next.cardId) ?? null : null;
    } else if (run) {
      card = null;
    } else {
      card = pickFromQueue(snapshot);
    }
    if (!card) {
      setCurrent(null);
      setRevealed(false);
      setPickedOption(null);
      setTypedAnswer(null);
      return;
    }
    const mode: StudyMode =
      Math.random() < 0.5 ? 'source-to-dest' : 'dest-to-source';
    shownAtRef.current = Date.now();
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
  }, [setFocusRun]);

  /**
   * Loads the active pair's cards. Keeps the card on screen (and whether it
   * was revealed or answered) when it is still valid, so switching tabs
   * and coming back does not replace it. Runs one load at a time; calls
   * that arrive meanwhile are folded into one follow-up load, made only if
   * the pair changed in the meantime.
   */
  const sync = useCallback(async () => {
    if (syncRunningRef.current) {
      syncAgainRef.current = true;
      return;
    }
    syncRunningRef.current = true;
    try {
      do {
        syncAgainRef.current = false;
        const deck = activeDeckRef.current;
        const key = deckKey(deck);
        if (!deck) {
          loadedDeckKeyRef.current = null;
          loadedDeckIdRef.current = null;
          setPool([]);
          setCounts(null);
          drawNext(null, null);
          continue;
        }
        if (key !== loadedDeckKeyRef.current && !currentRef.current) {
          // Only show the spinner when nothing is on screen yet; hiding a
          // card would also throw away a half-typed answer.
          setLoading(true);
        }
        const snapshot = await loadQueue(db, deck.id, groupPercentRef.current);
        const cards = snapshot.cards;
        if (deckKey(activeDeckRef.current) !== key) {
          // The pair changed while loading: load again for the new one.
          syncAgainRef.current = true;
          continue;
        }
        setPool(cards);
        setCounts(snapshot.counts);
        const shown = currentRef.current?.card ?? null;
        if (!canKeepCard(shown, loadedDeckKeyRef.current, key, cards)) {
          drawNext(snapshot, deck);
        }
        loadedDeckKeyRef.current = key;
        loadedDeckIdRef.current = deck.id;
      } while (
        syncAgainRef.current &&
        deckKey(activeDeckRef.current) !== loadedDeckKeyRef.current
      );
    } finally {
      syncRunningRef.current = false;
      syncAgainRef.current = false;
      setLoading(false);
    }
  }, [db, drawNext]);

  // A different group size fills open places right away (the card on
  // screen stays).
  useEffect(() => {
    const deck = activeDeckRef.current;
    if (!deck || loadedDeckIdRef.current !== deck.id) return;
    loadPool(deck.id).catch(() => undefined);
  }, [learningGroupPercent, loadPool]);

  // A focused run was started (or ended): replace the card on screen.
  useEffect(() => {
    const run = focusRunRef.current;
    const started = !!focus && run?.focusId !== focus.id;
    const ended = !focus && !!run;
    if (!started && !ended) return;
    setFocusRun(
      focus ? startFocusRun(focus.id, focus.deckId, focus.title, focus.cardIds) : null
    );
    currentRef.current = null;
    setCurrent(null);
    loadedDeckKeyRef.current = null;
    void sync();
  }, [focus, setFocusRun, sync]);

  // Coming back to the tab: refresh the pool, keep the card if still valid.
  useFocusEffect(
    useCallback(() => {
      void sync();
      loadToday().catch(() => undefined);
    }, [sync, loadToday])
  );

  // Pair switched (or renamed) while this screen stays mounted.
  useEffect(() => {
    void sync();
  }, [activeDeck?.id, activeDeck?.sourceLanguage, activeDeck?.destinationLanguage, sync]);

  const reveal = useCallback(() => {
    setRevealed(true);
  }, []);

  const grade = useCallback(
    async (correct: boolean) => {
      if (!current || !activeDeck) return;
      // One grade per drawn card: ignore double taps and swipe + tap.
      if (!gradeGuardRef.current.begin(current.drawId)) return;
      if (current.format === 'flashcard') answerHaptic(correct);
      try {
        await cardsDb.gradeCard(db, current.card.id, correct, archiveAfterCorrect, {
          mode: current.format,
          direction: current.mode,
          durationMs: Date.now() - shownAtRef.current,
        });
      } catch (err) {
        gradeGuardRef.current.release(current.drawId);
        throw err;
      }
      if (focusRunRef.current) {
        setFocusRun(recordFocusAnswer(focusRunRef.current, current.card.id, correct));
      }
      drawNext(await loadPool(activeDeck.id), activeDeck);
      const before = todayLoadedRef.current ? todayRef.current : null;
      try {
        const after = await loadToday();
        // Same day only: an answer just after midnight starts a new count.
        if (
          before &&
          after.day === before.day &&
          justReachedGoal(before.answered, after.answered, dailyGoal)
        ) {
          const streak = computeStreak(await getStudyDays(db), after.day);
          setGoalSummary({ today: after, goal: dailyGoal, streak });
        }
        if (before && before.answered === 0 && after.answered > 0) {
          // First answer today: the reminders now mention the streak.
          void refreshStudyReminder(db);
        }
        const stats = await getMilestoneStats(db, after.day, after.answered, dailyGoal);
        const fresh = await claimNewMilestones(db, stats);
        if (fresh.length > 0) setNewBadges(fresh);
      } catch {
        // Progress display only; the answer itself is saved.
      }
    },
    [activeDeck, current, db, archiveAfterCorrect, drawNext, loadPool, setFocusRun, loadToday, dailyGoal]
  );

  const answerChoice = useCallback((option: string) => {
    if (!current || current.format !== 'choice' || revealed) return;
    answerHaptic(
      option.trim().toLocaleLowerCase() === current.answer.trim().toLocaleLowerCase()
    );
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
      answerHaptic(compareAnswer(text, current.answer).exact);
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
    /** Learning / waiting / learned counts for the pair. */
    counts,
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
    refresh: sync,
    /** The running hard-words review (or other focused run), if any. */
    focusRun,
    endFocus,
    /** Today's answers (all pairs) and the daily goal. */
    today,
    dailyGoal,
    goalSummary,
    dismissGoalSummary,
    newBadges,
    dismissBadges,
  };
}
