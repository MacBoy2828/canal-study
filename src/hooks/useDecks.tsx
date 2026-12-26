import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useSQLiteContext } from 'expo-sqlite';

import * as cardsDb from '@/src/db/cards';
import * as decksDb from '@/src/db/decks';
import {
  getSettings,
  setActiveDeckId,
  setArchiveAfterCorrect as saveArchiveAfterCorrect,
  setDailyGoal as saveDailyGoal,
  setLearningGroupPercent as saveLearningGroupPercent,
  setModeWeights as saveModeWeights,
} from '@/src/db/settings';
import type { Deck, NewDeck } from '@/src/db/types';
import { DEFAULT_DAILY_GOAL } from '@/src/study/dailyGoal';
import { DEFAULT_GROUP_PERCENT } from '@/src/study/learningQueue';
import type { QuestionDirection } from '@/src/study/questionDirection';
import { DEFAULT_MODE_WEIGHTS, type ModeWeights } from '@/src/study/studyFormat';

type DecksContextValue = {
  decks: Deck[];
  activeDeck: Deck | null;
  archiveAfterCorrect: number;
  loading: boolean;
  refresh: () => Promise<void>;
  create: (input: NewDeck) => Promise<Deck>;
  update: (id: string, input: NewDeck) => Promise<void>;
  remove: (id: string) => Promise<void>;
  select: (id: string) => Promise<void>;
  /** Which side Study asks for a pair; applies from the next card. */
  setQuestionDirection: (id: string, direction: QuestionDirection) => Promise<void>;
  setArchiveAfterCorrect: (value: number) => Promise<void>;
  /** How often each study format appears. */
  modeWeights: ModeWeights;
  setModeWeights: (value: ModeWeights) => Promise<void>;
  /** Cards to answer per day. */
  dailyGoal: number;
  setDailyGoal: (value: number) => Promise<void>;
  /** Share of a pair's active cards in its learning group. */
  learningGroupPercent: number;
  setLearningGroupPercent: (value: number) => Promise<void>;
};

const DecksContext = createContext<DecksContextValue | null>(null);

export function DecksProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [activeDeck, setActiveDeck] = useState<Deck | null>(null);
  const [archiveAfterCorrect, setArchiveAfterCorrectState] = useState(10);
  const [modeWeights, setModeWeightsState] = useState<ModeWeights>(DEFAULT_MODE_WEIGHTS);
  const [dailyGoal, setDailyGoalState] = useState(DEFAULT_DAILY_GOAL);
  const [learningGroupPercent, setLearningGroupPercentState] = useState<number>(DEFAULT_GROUP_PERCENT);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const [allDecks, settings] = await Promise.all([
        decksDb.listDecks(db),
        getSettings(db),
      ]);
      setDecks(allDecks);
      setArchiveAfterCorrectState(settings.archiveAfterCorrect);
      setModeWeightsState(settings.modeWeights);
      setDailyGoalState(settings.dailyGoal);
      setLearningGroupPercentState(settings.learningGroupPercent);

      let current: Deck | null = null;
      if (settings.activeDeckId) {
        current =
          allDecks.find((d) => d.id === settings.activeDeckId) ?? null;
      }
      if (!current && allDecks.length > 0) {
        current = allDecks[0];
      }

      if (current && settings.activeDeckId !== current.id) {
        await setActiveDeckId(db, current.id);
      }
      if (!current && settings.activeDeckId) {
        await setActiveDeckId(db, null);
      }

      setActiveDeck(current);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const create = useCallback(
    async (input: NewDeck) => {
      const deck = await decksDb.createDeck(db, input);
      await setActiveDeckId(db, deck.id);
      await refresh();
      return deck;
    },
    [db, refresh]
  );

  const update = useCallback(
    async (id: string, input: NewDeck) => {
      await decksDb.updateDeck(db, id, input);
      await refresh();
    },
    [db, refresh]
  );

  const remove = useCallback(
    async (id: string) => {
      await decksDb.deleteDeck(db, id);
      const settings = await getSettings(db);
      if (settings.activeDeckId === id) {
        const remaining = await decksDb.listDecks(db);
        await setActiveDeckId(db, remaining[0]?.id ?? null);
      }
      await refresh();
    },
    [db, refresh]
  );

  const select = useCallback(
    async (id: string) => {
      await setActiveDeckId(db, id);
      await refresh();
    },
    [db, refresh]
  );

  const setQuestionDirection = useCallback(
    async (id: string, direction: QuestionDirection) => {
      const clean = await decksDb.setQuestionDirection(db, id, direction);
      // Update in place; a full refresh is not needed for this.
      setDecks((list) => list.map((d) => (d.id === id ? { ...d, questionDirection: clean } : d)));
      setActiveDeck((d) => (d && d.id === id ? { ...d, questionDirection: clean } : d));
    },
    [db]
  );

  const setArchiveAfterCorrect = useCallback(
    async (value: number) => {
      const clamped = Math.max(1, Math.min(100, Math.round(value)));
      await saveArchiveAfterCorrect(db, clamped);
      await cardsDb.reconcileArchiveStatuses(db, clamped);
      setArchiveAfterCorrectState(clamped);
    },
    [db]
  );

  const setModeWeights = useCallback(
    async (value: ModeWeights) => {
      setModeWeightsState(await saveModeWeights(db, value));
    },
    [db]
  );

  const setDailyGoal = useCallback(
    async (value: number) => {
      setDailyGoalState(await saveDailyGoal(db, value));
    },
    [db]
  );

  const setLearningGroupPercent = useCallback(
    async (value: number) => {
      setLearningGroupPercentState(await saveLearningGroupPercent(db, value));
    },
    [db]
  );

  const value = useMemo(
    () => ({
      decks,
      activeDeck,
      archiveAfterCorrect,
      loading,
      refresh,
      create,
      update,
      remove,
      select,
      setQuestionDirection,
      setArchiveAfterCorrect,
      modeWeights,
      setModeWeights,
      dailyGoal,
      setDailyGoal,
      learningGroupPercent,
      setLearningGroupPercent,
    }),
    [
      decks,
      activeDeck,
      archiveAfterCorrect,
      loading,
      refresh,
      create,
      update,
      remove,
      select,
      setQuestionDirection,
      setArchiveAfterCorrect,
      modeWeights,
      setModeWeights,
      dailyGoal,
      setDailyGoal,
      learningGroupPercent,
      setLearningGroupPercent,
    ]
  );

  return (
    <DecksContext.Provider value={value}>{children}</DecksContext.Provider>
  );
}

export function useDecks(): DecksContextValue {
  const value = useContext(DecksContext);
  if (!value) {
    throw new Error('useDecks must be used within DecksProvider');
  }
  return value;
}
