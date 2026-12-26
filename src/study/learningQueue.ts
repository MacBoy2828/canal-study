/**
 * The per-pair learning group: which card to ask next.
 *
 * Every active card of a pair is in one of three places:
 * - waiting: not started in the group yet (no progress saved);
 * - learning: in the group; asked again a few cards after each answer;
 * - learned: answered right 3 times in a row; comes back for review after
 *   about 3, 7, 16, then 35 days.
 *
 * The group holds a share of the pair's active cards (10/25/50%, at least
 * 20, or every card if there are fewer). A waiting card joins only when a
 * place opens: a card is learned, archived or deleted. A wrong answer puts
 * a learned card back in the group, even if that makes it larger for a
 * while.
 *
 * "Steps" count answers given in the pair. A card answered at step n with
 * a gap of g is ready again at step n + 1 + g, so g other cards come first.
 *
 * Pure functions only (no database), so the behaviour is easy to test.
 */

export type LearningStage = 'learning' | 'learned';

export type CardProgress = {
  cardId: string;
  stage: LearningStage;
  /** Correct answers in a row while learning. */
  streak: number;
  /** Learning: step when it is ready again; null = not asked in the group yet. */
  dueStep: number | null;
  /** Learned: index into REVIEW_DAYS of the current interval. */
  level: number;
  /** Learned: when the review is due (ms since 1970). */
  dueAt: number | null;
};

/** What the queue needs to know about a card. */
export type QueueCard = {
  id: string;
  timesShown: number;
  timesCorrect: number;
  createdAt: number;
};

export type QueueState = {
  /** Answers given in this pair so far. */
  step: number;
  /** The card asked last, never asked twice in a row if there is another. */
  lastCardId: string | null;
  progress: ReadonlyMap<string, CardProgress>;
};

export const GROUP_PERCENT_OPTIONS = [10, 25, 50] as const;
export type GroupPercent = (typeof GROUP_PERCENT_OPTIONS)[number];
export const DEFAULT_GROUP_PERCENT: GroupPercent = 25;
export const MIN_GROUP_SIZE = 20;

/** Right answers in a row that make a card learned. */
export const LEARNED_AFTER = 3;
/** Other cards before a wrong card comes back. */
export const WRONG_GAP: readonly [number, number] = [5, 8];
/** Other cards before a right (but not yet learned) card comes back. */
export const RIGHT_GAP: readonly [number, number] = [15, 20];
/** Days until each review of a learned card; the last one repeats. */
export const REVIEW_DAYS = [3, 7, 16, 35] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export function sanitizeGroupPercent(value: unknown): GroupPercent {
  return GROUP_PERCENT_OPTIONS.includes(value as GroupPercent)
    ? (value as GroupPercent)
    : DEFAULT_GROUP_PERCENT;
}

/** How many cards the learning group should hold. */
export function groupTarget(activeCount: number, percent: number): number {
  if (activeCount <= 0) return 0;
  const share = Math.round((activeCount * percent) / 100);
  return Math.min(activeCount, Math.max(MIN_GROUP_SIZE, share));
}

/**
 * Order in which waiting cards join the group: cards you got wrong
 * (most wrong answers first), then other started cards, then new cards;
 * oldest first within each.
 */
export function joinOrder(a: QueueCard, b: QueueCard): number {
  const rank = (c: QueueCard) =>
    c.timesShown > c.timesCorrect ? 0 : c.timesShown > 0 ? 1 : 2;
  return (
    rank(a) - rank(b) ||
    (b.timesShown - b.timesCorrect) - (a.timesShown - a.timesCorrect) ||
    a.createdAt - b.createdAt ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

export function freshProgress(cardId: string): CardProgress {
  return { cardId, stage: 'learning', streak: 0, dueStep: null, level: 0, dueAt: null };
}

/**
 * Waiting cards that should join the group now, in order, to bring it up
 * to its size. Cards in the group that are no longer active (archived or
 * deleted) do not count, so their places are filled.
 */
export function cardsToJoin(
  cards: readonly QueueCard[],
  progress: ReadonlyMap<string, CardProgress>,
  percent: number
): QueueCard[] {
  const target = groupTarget(cards.length, percent);
  let learning = 0;
  const waiting: QueueCard[] = [];
  for (const card of cards) {
    const p = progress.get(card.id);
    if (!p) waiting.push(card);
    else if (p.stage === 'learning') learning += 1;
  }
  const open = target - learning;
  if (open <= 0) return [];
  return waiting.sort(joinOrder).slice(0, open);
}

export type QueueCounts = { learning: number; waiting: number; learned: number; due: number };

export function queueCounts(
  cards: readonly QueueCard[],
  progress: ReadonlyMap<string, CardProgress>,
  now: number
): QueueCounts {
  const counts: QueueCounts = { learning: 0, waiting: 0, learned: 0, due: 0 };
  for (const card of cards) {
    const p = progress.get(card.id);
    if (!p) counts.waiting += 1;
    else if (p.stage === 'learning') counts.learning += 1;
    else {
      counts.learned += 1;
      if (p.dueAt !== null && p.dueAt <= now) counts.due += 1;
    }
  }
  return counts;
}

/**
 * The next card to ask, among the active `cards`. Call after adding the
 * cards from `cardsToJoin`. In order of preference:
 * 1. a learning card whose repeat is due (the longest overdue first);
 * 2. a learned card due for review (the longest overdue first);
 * 3. a learning card not asked in the group yet (in join order);
 * 4. otherwise the nearest one: the learning card due soonest, then the
 *    learned card due soonest, then any card.
 * Never the card asked last, unless it is the only one.
 * Returns null only when there are no cards.
 */
export function chooseNextCard(
  cards: readonly QueueCard[],
  state: QueueState,
  now: number
): string | null {
  if (cards.length === 0) return null;
  if (cards.length === 1) return cards[0].id;
  const candidates = cards.filter((c) => c.id !== state.lastCardId);

  let repeat: { id: string; due: number } | null = null;
  let review: { id: string; due: number } | null = null;
  const fresh: QueueCard[] = [];
  let nearestLearning: { id: string; due: number } | null = null;
  let nearestLearned: { id: string; due: number } | null = null;

  for (const card of candidates) {
    const p = state.progress.get(card.id);
    if (!p) continue;
    if (p.stage === 'learning') {
      if (p.dueStep === null) {
        fresh.push(card);
      } else if (p.dueStep <= state.step) {
        if (!repeat || p.dueStep < repeat.due) repeat = { id: card.id, due: p.dueStep };
      } else if (!nearestLearning || p.dueStep < nearestLearning.due) {
        nearestLearning = { id: card.id, due: p.dueStep };
      }
    } else {
      const due = p.dueAt ?? 0;
      if (due <= now) {
        if (!review || due < review.due) review = { id: card.id, due };
      } else if (!nearestLearned || due < nearestLearned.due) {
        nearestLearned = { id: card.id, due };
      }
    }
  }

  if (repeat) return repeat.id;
  if (review) return review.id;
  if (fresh.length > 0) return [...fresh].sort(joinOrder)[0].id;
  if (nearestLearning) return nearestLearning.id;
  if (nearestLearned) return nearestLearned.id;
  // Only waiting cards besides the last one (the group is full of the
  // last card alone, which cannot happen with a group of 20+): any card.
  return [...candidates].sort(joinOrder)[0].id;
}

function gap([min, max]: readonly [number, number], random: () => number): number {
  return min + Math.floor(random() * (max - min + 1));
}

/**
 * The card's progress after an answer given at `step` (before counting
 * it). A waiting card answered anyway (for example in a hard-words review)
 * joins the group.
 */
export function applyAnswer(
  previous: CardProgress | undefined,
  cardId: string,
  correct: boolean,
  step: number,
  now: number,
  random: () => number = Math.random
): CardProgress {
  const p = previous ?? freshProgress(cardId);
  if (!correct) {
    return {
      cardId,
      stage: 'learning',
      streak: 0,
      dueStep: step + 1 + gap(WRONG_GAP, random),
      level: 0,
      dueAt: null,
    };
  }
  if (p.stage === 'learned') {
    const level = Math.min(p.level + 1, REVIEW_DAYS.length - 1);
    return { ...p, cardId, level, dueAt: now + REVIEW_DAYS[level] * DAY_MS };
  }
  const streak = p.streak + 1;
  if (streak >= LEARNED_AFTER) {
    return {
      cardId,
      stage: 'learned',
      streak,
      dueStep: null,
      level: 0,
      dueAt: now + REVIEW_DAYS[0] * DAY_MS,
    };
  }
  return { ...p, cardId, streak, dueStep: step + 1 + gap(RIGHT_GAP, random) };
}
