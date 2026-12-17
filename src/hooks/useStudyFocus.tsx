import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

/** A request to study a fixed list of cards next (e.g. hardest words). */
export type StudyFocus = {
  id: number;
  deckId: string;
  title: string;
  cardIds: string[];
};

type StudyFocusValue = {
  focus: StudyFocus | null;
  start: (deckId: string, title: string, cardIds: string[]) => void;
  end: () => void;
};

const StudyFocusContext = createContext<StudyFocusValue | null>(null);

export function StudyFocusProvider({ children }: { children: ReactNode }) {
  const [focus, setFocus] = useState<StudyFocus | null>(null);
  const nextId = useRef(0);

  const start = useCallback((deckId: string, title: string, cardIds: string[]) => {
    nextId.current += 1;
    setFocus({ id: nextId.current, deckId, title, cardIds });
  }, []);
  const end = useCallback(() => setFocus(null), []);

  const value = useMemo(() => ({ focus, start, end }), [focus, start, end]);
  return <StudyFocusContext.Provider value={value}>{children}</StudyFocusContext.Provider>;
}

export function useStudyFocus(): StudyFocusValue {
  const value = useContext(StudyFocusContext);
  if (!value) throw new Error('useStudyFocus must be used inside StudyFocusProvider');
  return value;
}
