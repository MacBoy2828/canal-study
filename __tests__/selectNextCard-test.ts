import type { Flashcard } from '@/src/db/types';
import { RECENT_HISTORY_SIZE, selectNextCard, studyCardWeight } from '@/src/study/selectNextCard';

function card(id: string, timesShown = 0, timesCorrect = 0): Flashcard {
  return {
    id,
    deckId: 'd',
    sourceText: id,
    destinationText: id,
    exampleText: '',
    timesShown,
    timesCorrect,
    status: 'active',
    createdAt: 0,
    updatedAt: 0,
  };
}

function countPicks(cards: Flashcard[], recent: string[], runs = 4000) {
  const counts: Record<string, number> = {};
  for (let i = 0; i < runs; i += 1) {
    const picked = selectNextCard(cards, recent);
    if (picked) counts[picked.id] = (counts[picked.id] ?? 0) + 1;
  }
  return counts;
}

afterEach(() => jest.restoreAllMocks());

describe('selectNextCard', () => {
  test('returns null for an empty pool and the only card for a pool of one', () => {
    expect(selectNextCard([], [])).toBeNull();
    const only = card('a', 3, 3);
    expect(selectNextCard([only], ['a'])).toBe(only);
  });

  test('never repeats the last card when there is another', () => {
    const cards = [card('a'), card('b')];
    expect(countPicks(cards, ['a'], 500)).toEqual({ b: 500 });
  });

  test('prefers missed and unseen cards over mastered ones', () => {
    const counts = countPicks([card('mastered', 8, 8), card('missed', 8, 2), card('new')], []);
    expect(counts.missed).toBeGreaterThan(counts.mastered * 5);
    expect(counts.new).toBeGreaterThan(counts.mastered * 2);
  });

  test('spreads recently shown cards apart', () => {
    const cards = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => card(id, 1, 1));
    const recent = ['a', 'b', 'c', 'd', 'e'];
    expect(recent.length).toBe(RECENT_HISTORY_SIZE);
    const counts = countPicks(cards, recent);
    const fresh = (counts.f ?? 0) + (counts.g ?? 0);
    expect(fresh).toBeGreaterThan(4000 * 0.7);
    expect(counts.e).toBeUndefined();
  });

  test('weights: unseen > missed > mastered (no jitter)', () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.5);
    const unseen = studyCardWeight(card('u'));
    const missed = studyCardWeight(card('m', 4, 1));
    const mastered = studyCardWeight(card('k', 4, 4));
    expect(unseen).toBeCloseTo(11);
    expect(missed).toBeCloseTo(1 + 5 / 5 + 9);
    expect(mastered).toBeCloseTo((1 + 5 / 5) * 0.3);
  });
});
