import {
  applyAnswer,
  cardsToJoin,
  chooseNextCard,
  freshProgress,
  groupTarget,
  queueCounts,
  REVIEW_DAYS,
  sanitizeGroupPercent,
  type CardProgress,
  type QueueCard,
} from '@/src/study/learningQueue';

const DAY = 24 * 60 * 60 * 1000;

function card(id: string, timesShown = 0, timesCorrect = 0, createdAt = 0): QueueCard {
  return { id, timesShown, timesCorrect, createdAt };
}

/** Small deterministic random numbers (mulberry32). */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('group size', () => {
  test('is the share of active cards, at least 20, or every card if fewer', () => {
    expect(groupTarget(0, 25)).toBe(0);
    expect(groupTarget(7, 25)).toBe(7);
    expect(groupTarget(30, 25)).toBe(20);
    expect(groupTarget(400, 25)).toBe(100);
    expect(groupTarget(400, 10)).toBe(40);
    expect(groupTarget(400, 50)).toBe(200);
    expect(groupTarget(100, 10)).toBe(20);
  });

  test('only 10, 25 and 50% are accepted; anything else is 25%', () => {
    expect(sanitizeGroupPercent(10)).toBe(10);
    expect(sanitizeGroupPercent(50)).toBe(50);
    expect(sanitizeGroupPercent(33)).toBe(25);
    expect(sanitizeGroupPercent(null)).toBe(25);
  });
});

describe('filling the group', () => {
  test('the first group takes wrong cards first, then started cards, then new ones', () => {
    const cards = [
      card('new-old', 0, 0, 1),
      card('started', 3, 3, 2),
      card('wrong-once', 2, 1, 3),
      card('wrong-often', 5, 1, 4),
      card('new-young', 0, 0, 5),
    ];
    const ids = cardsToJoin(cards, new Map(), 25).map((c) => c.id);
    expect(ids).toEqual(['wrong-often', 'wrong-once', 'started', 'new-old', 'new-young']);
  });

  test('only open places are filled', () => {
    const cards = Array.from({ length: 100 }, (_, i) => card(`c${i}`, 0, 0, i));
    const progress = new Map<string, CardProgress>();
    for (let i = 0; i < 18; i += 1) progress.set(`c${i}`, freshProgress(`c${i}`));
    // Learned cards do not take a place.
    progress.set('c50', { ...freshProgress('c50'), stage: 'learned', dueAt: 0 });
    const joining = cardsToJoin(cards, progress, 10).map((c) => c.id);
    expect(joining).toEqual(['c18', 'c19']);
  });

  test('archived or deleted group cards free their place', () => {
    const progress = new Map<string, CardProgress>();
    const cards = Array.from({ length: 30 }, (_, i) => card(`c${i}`, 0, 0, i));
    for (let i = 0; i < 20; i += 1) progress.set(`c${i}`, freshProgress(`c${i}`));
    expect(cardsToJoin(cards, progress, 25)).toEqual([]);
    // c3 was archived: it is no longer among the active cards.
    const active = cards.filter((c) => c.id !== 'c3');
    expect(cardsToJoin(active, progress, 25).map((c) => c.id)).toEqual(['c20']);
  });
});

describe('answers', () => {
  const fixed = () => 0; // smallest gap

  test('a wrong card comes back after 5-8 other cards, then after 15-20 once right', () => {
    const wrong = applyAnswer(undefined, 'a', false, 10, 0, fixed);
    expect(wrong).toMatchObject({ stage: 'learning', streak: 0, dueStep: 16 });
    expect(applyAnswer(undefined, 'a', false, 10, 0, () => 0.999).dueStep).toBe(19);
    const right = applyAnswer(wrong, 'a', true, 16, 0, fixed);
    expect(right).toMatchObject({ stage: 'learning', streak: 1, dueStep: 32 });
    expect(applyAnswer(wrong, 'a', true, 16, 0, () => 0.999).dueStep).toBe(37);
  });

  test('3 right in a row makes a card learned, reviewed after 3, 7, 16, then 35 days', () => {
    let p = applyAnswer(undefined, 'a', true, 0, 0, fixed);
    p = applyAnswer(p, 'a', true, 20, 0, fixed);
    expect(p.stage).toBe('learning');
    p = applyAnswer(p, 'a', true, 40, 0, fixed);
    expect(p).toMatchObject({ stage: 'learned', level: 0, dueAt: 3 * DAY });
    const days: number[] = [REVIEW_DAYS[0]];
    let now = 0;
    for (let i = 0; i < 4; i += 1) {
      now = p.dueAt!;
      p = applyAnswer(p, 'a', true, 100 + i, now, fixed);
      days.push((p.dueAt! - now) / DAY);
    }
    expect(days).toEqual([3, 7, 16, 35, 35]);
  });

  test('a wrong answer resets the streak, and a learned card goes back to the group', () => {
    let p = applyAnswer(undefined, 'a', true, 0, 0, fixed);
    p = applyAnswer(p, 'a', true, 20, 0, fixed);
    p = applyAnswer(p, 'a', false, 40, 0, fixed);
    expect(p).toMatchObject({ stage: 'learning', streak: 0 });
    const learned: CardProgress = { ...freshProgress('b'), stage: 'learned', level: 2, dueAt: 5 };
    expect(applyAnswer(learned, 'b', false, 7, 10, fixed)).toMatchObject({
      stage: 'learning',
      streak: 0,
      level: 0,
      dueStep: 13,
      dueAt: null,
    });
  });
});

describe('choosing the next card', () => {
  const cards = ['a', 'b', 'c', 'd'].map((id, i) => card(id, 0, 0, i));

  test('a due repeat comes before a due review, which comes before a fresh card', () => {
    const progress = new Map<string, CardProgress>([
      ['a', freshProgress('a')],
      ['b', { ...freshProgress('b'), stage: 'learned', dueAt: 100 }],
      ['c', { ...freshProgress('c'), dueStep: 5 }],
    ]);
    const state = { step: 5, lastCardId: null, progress };
    expect(chooseNextCard(cards, state, 200)).toBe('c');
    expect(chooseNextCard(cards, { ...state, step: 4 }, 200)).toBe('b');
    expect(chooseNextCard(cards, { ...state, step: 4 }, 50)).toBe('a');
  });

  test('never the same card twice in a row, unless it is the only one', () => {
    const progress = new Map<string, CardProgress>([
      ['a', { ...freshProgress('a'), dueStep: 0 }],
      ['b', { ...freshProgress('b'), dueStep: 50 }],
    ]);
    const two = cards.slice(0, 2);
    expect(chooseNextCard(two, { step: 10, lastCardId: 'a', progress }, 0)).toBe('b');
    expect(chooseNextCard([cards[0]], { step: 10, lastCardId: 'a', progress }, 0)).toBe('a');
  });

  test('when nothing is ready, the nearest card is used (never an empty screen)', () => {
    const progress = new Map<string, CardProgress>([
      ['a', { ...freshProgress('a'), dueStep: 30 }],
      ['b', { ...freshProgress('b'), dueStep: 12 }],
      ['c', { ...freshProgress('c'), stage: 'learned', dueAt: 10 * DAY }],
      ['d', { ...freshProgress('d'), stage: 'learned', dueAt: 2 * DAY }],
    ]);
    expect(chooseNextCard(cards, { step: 3, lastCardId: null, progress }, 0)).toBe('b');
    expect(chooseNextCard(cards, { step: 3, lastCardId: 'b', progress }, 0)).toBe('a');
    const learnedOnly = new Map([...progress].filter(([, p]) => p.stage === 'learned'));
    expect(chooseNextCard(cards.slice(2), { step: 3, lastCardId: null, progress: learnedOnly }, 0)).toBe('d');
    expect(chooseNextCard([], { step: 0, lastCardId: null, progress }, 0)).toBeNull();
  });
});

/**
 * 400 new cards, 25% group. A learner who is right about 70% of the time
 * (more often once a card is familiar). Mirrors what the app does on each
 * answer: fill open places, choose, answer.
 */
describe('simulation: 400 cards', () => {
  const random = seeded(42);
  const cards = Array.from({ length: 400 }, (_, i) => card(`c${i}`, 0, 0, i));
  const progress = new Map<string, CardProgress>();
  let step = 0;
  let lastCardId: string | null = null;
  let now = Date.UTC(2026, 0, 1);

  const lastSeen = new Map<string, { step: number; correct: boolean; afterWrong: boolean }>();
  const wrongGaps: number[] = [];
  const rightAfterWrongGaps: number[] = [];
  const shownWhileWaiting = new Set<string>();
  const joinViolations: string[] = [];
  const notFull: string[] = [];
  let repeatsInARow = 0;
  let joinedTotal = 0;
  let learnedTotal = 0;

  // Long enough for reviews to come due; short enough that cards are still
  // waiting at the end (afterwards the nearest card may come back sooner).
  for (let answer = 0; answer < 1200; answer += 1) {
    // 1. Fill open places, checking that a card only joins when one is open.
    const learningBefore = [...progress.values()].filter((p) => p.stage === 'learning').length;
    const target = groupTarget(cards.length, 25);
    const joining = cardsToJoin(cards, progress, 25);
    if (joining.length > 0 && learningBefore + joining.length > target) {
      joinViolations.push(`step ${step}: ${learningBefore} + ${joining.length} > ${target}`);
    }
    for (const c of joining) progress.set(c.id, freshProgress(c.id));
    joinedTotal += joining.length;
    const learningNow = learningBefore + joining.length;
    const stillWaiting = progress.size < cards.length;
    if (stillWaiting && learningNow < target) notFull.push(`step ${step}: ${learningNow}`);

    // 2. Choose.
    const id: string = chooseNextCard(cards, { step, lastCardId, progress }, now)!;
    if (id === lastCardId) repeatsInARow += 1;
    if (!progress.has(id)) shownWhileWaiting.add(id);

    // 3. Answer.
    const before = progress.get(id);
    const familiarity = before?.streak ?? 0;
    const correct = random() < 0.6 + familiarity * 0.15;
    const prev = lastSeen.get(id);
    if (prev && !prev.correct) wrongGaps.push(step - prev.step - 1);
    if (prev && prev.correct && prev.afterWrong) rightAfterWrongGaps.push(step - prev.step - 1);
    const next = applyAnswer(before, id, correct, step, now, random);
    if (before?.stage === 'learning' && next.stage === 'learned') learnedTotal += 1;
    progress.set(id, next);
    lastSeen.set(id, { step, correct, afterWrong: correct && !!prev && !prev.correct });
    lastCardId = id;
    step += 1;
    now += 15_000; // 15 s per answer
    if (answer % 100 === 99) now += DAY; // a study session per day
  }

  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  const percentile = (xs: number[], q: number) => sorted(xs)[Math.floor((xs.length - 1) * q)];

  test('wrong cards come back after about 5-8 other cards', () => {
    expect(wrongGaps.length).toBeGreaterThan(200);
    expect(Math.min(...wrongGaps)).toBeGreaterThanOrEqual(5);
    expect(percentile(wrongGaps, 0.5)).toBeLessThanOrEqual(8);
    expect(percentile(wrongGaps, 0.9)).toBeLessThanOrEqual(10);
  });

  test('once right, they come back after about 15-20 other cards', () => {
    expect(rightAfterWrongGaps.length).toBeGreaterThan(100);
    expect(Math.min(...rightAfterWrongGaps)).toBeGreaterThanOrEqual(15);
    expect(percentile(rightAfterWrongGaps, 0.5)).toBeLessThanOrEqual(20);
    expect(percentile(rightAfterWrongGaps, 0.9)).toBeLessThanOrEqual(23);
  });

  test('new cards join only when a place opens', () => {
    expect(joinViolations).toEqual([]);
    expect(notFull).toEqual([]);
    // The first fill, then at most one card for each card learned (fewer
    // while lapsed reviews make the group larger than its size).
    expect(learnedTotal).toBeGreaterThan(100);
    expect(joinedTotal).toBeGreaterThan(100);
    expect(joinedTotal).toBeLessThanOrEqual(100 + learnedTotal);
    expect(joinedTotal).toBeLessThan(400);
    expect(shownWhileWaiting.size).toBe(0);
  });

  test('never the same card twice in a row', () => {
    expect(repeatsInARow).toBe(0);
  });

  test('counts add up to the pair', () => {
    const counts = queueCounts(cards, progress, now);
    expect(counts.learning + counts.waiting + counts.learned).toBe(400);
    expect(counts.learning).toBeLessThanOrEqual(100);
  });
});
