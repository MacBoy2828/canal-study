import { parseArchiveAfterCorrectInput } from '@/src/db/settings';
import { GradeGuard } from '@/src/study/gradeGuard';
import {
  DEFAULT_MODE_WEIGHTS,
  modeShares,
  pickStudyFormat,
  sanitizeModeWeights,
  type ModeWeights,
} from '@/src/study/studyFormat';

describe('archive-after input', () => {
  test.each([
    ['10', 10],
    [' 3 ', 3],
    ['1', 1],
    ['100', 100],
    ['۱۲', 12],
    ['٧', 7],
    ['0', null],
    ['101', null],
    ['', null],
    ['abc', null],
    ['5.5', null],
    ['-4', null],
  ])('%p → %p', (input, expected) => {
    expect(parseArchiveAfterCorrectInput(input)).toBe(expected);
  });
});

describe('study mode weights', () => {
  test('sanitize clamps, rounds and falls back to defaults when all are zero', () => {
    expect(sanitizeModeWeights({ flashcard: 0, choice: 0, typed: 0 })).toEqual(DEFAULT_MODE_WEIGHTS);
    expect(sanitizeModeWeights({ flashcard: 99, choice: -2, typed: 2.6 })).toEqual({
      flashcard: 10,
      choice: 0,
      typed: 3,
    });
  });

  test('shares are percentages', () => {
    expect(modeShares({ flashcard: 3, choice: 1, typed: 1 })).toEqual({ flashcard: 60, choice: 20, typed: 20 });
  });

  test('pick follows the weights and skips choice when it is not possible', () => {
    const count = (w: ModeWeights, choicePossible: boolean) => {
      const r = { flashcard: 0, choice: 0, typed: 0 };
      for (let i = 0; i < 1000; i += 1) r[pickStudyFormat(w, choicePossible, () => i / 1000)] += 1;
      return r;
    };
    const w = { flashcard: 3, choice: 1, typed: 1 };
    expect(count(w, true)).toEqual({ flashcard: 600, choice: 200, typed: 200 });
    expect(count(w, false)).toEqual({ flashcard: 750, choice: 0, typed: 250 });
    expect(count({ flashcard: 0, choice: 1, typed: 0 }, false)).toEqual({ flashcard: 1000, choice: 0, typed: 0 });
  });
});

describe('GradeGuard', () => {
  test('grades a card only once until it is released', () => {
    const guard = new GradeGuard();
    expect(guard.begin(1)).toBe(true);
    expect(guard.begin(1)).toBe(false);
    guard.release(1);
    expect(guard.begin(2)).toBe(true);
  });
});
