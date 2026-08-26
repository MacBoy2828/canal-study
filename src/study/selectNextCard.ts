import type { Flashcard } from '@/src/db/types';

/** How many recent picks to spread apart when the pool is large enough. */
export const RECENT_HISTORY_SIZE = 5;

/**
 * Weight a card for the next study pick.
 * Unseen and missed cards rank higher; fully mastered cards rank lower.
 */
export function studyCardWeight(card: Flashcard): number {
  let weight = 1;

  if (card.timesShown === 0) {
    weight += 10;
  } else {
    // Less exposure → higher chance (helps new cards catch up quickly).
    weight += 5 / (1 + card.timesShown);
  }

  const wrongCount = card.timesShown - card.timesCorrect;
  weight += wrongCount * 3;

  if (card.timesShown > 0 && card.timesCorrect === card.timesShown) {
    weight *= 0.3;
  }

  // Small jitter so ties and equal pools still feel varied.
  weight *= 0.85 + Math.random() * 0.3;

  return weight;
}

function weightedPick(cards: Flashcard[], weights: number[]): Flashcard {
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (total <= 0) {
    return cards[Math.floor(Math.random() * cards.length)];
  }

  let roll = Math.random() * total;
  for (let i = 0; i < cards.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return cards[i];
  }

  return cards[cards.length - 1];
}

/**
 * Pick the next card to study.
 * Avoids back-to-back repeats and spreads recent cards when possible.
 */
export function selectNextCard(
  cards: Flashcard[],
  recentCardIds: readonly string[]
): Flashcard | null {
  if (cards.length === 0) return null;
  if (cards.length === 1) return cards[0];

  const lastId = recentCardIds[recentCardIds.length - 1];
  let candidates = lastId
    ? cards.filter((card) => card.id !== lastId)
    : cards;
  if (candidates.length === 0) candidates = cards;

  const recentSet = new Set(recentCardIds.slice(-RECENT_HISTORY_SIZE));
  const canSpread = cards.length > recentSet.size;

  const weights = candidates.map((card) => {
    let weight = studyCardWeight(card);
    if (canSpread && recentSet.has(card.id)) {
      weight *= 0.12;
    }
    return weight;
  });

  return weightedPick(candidates, weights);
}
