/**
 * A short study run over a fixed list of cards (for example your hardest
 * words): each card is asked once, then the run ends with a score.
 */
export type FocusRun = {
  focusId: number;
  deckId: string;
  title: string;
  /** Cards still to ask, in order. */
  queue: string[];
  total: number;
  answered: number;
  correct: number;
  done: boolean;
};

export function startFocusRun(
  focusId: number,
  deckId: string,
  title: string,
  cardIds: string[],
  random: () => number = Math.random
): FocusRun {
  const queue = [...new Set(cardIds)];
  for (let i = queue.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  return { focusId, deckId, title, queue, total: queue.length, answered: 0, correct: 0, done: queue.length === 0 };
}

/**
 * The next card to ask among the cards still in Study. Cards that left
 * Study (deleted or archived elsewhere) are skipped and do not count.
 */
export function nextFocusCard(run: FocusRun, availableIds: ReadonlySet<string>): {
  run: FocusRun;
  cardId: string | null;
} {
  const queue = run.queue.filter((id) => availableIds.has(id));
  const skipped = run.queue.length - queue.length;
  const next: FocusRun = { ...run, queue, total: run.total - skipped };
  if (queue.length === 0) return { run: { ...next, done: true }, cardId: null };
  return { run: next, cardId: queue[0] };
}

export function recordFocusAnswer(run: FocusRun, cardId: string, correct: boolean): FocusRun {
  if (!run.queue.includes(cardId)) return run;
  return {
    ...run,
    queue: run.queue.filter((id) => id !== cardId),
    answered: run.answered + 1,
    correct: run.correct + (correct ? 1 : 0),
  };
}
