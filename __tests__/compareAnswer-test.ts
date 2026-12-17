import { compareAnswer, isExactAnswer } from '@/src/study/compareAnswer';

/** Compact view of a diff: [match] ![wrong] +[missing] -[extra]. */
function show(typed: string, expected: string): string {
  const mark = { match: '', wrong: '!', missing: '+', extra: '-' } as const;
  return compareAnswer(typed, expected)
    .segments.map((s) => `${mark[s.kind]}[${s.text}]`)
    .join('');
}

describe('compareAnswer', () => {
  test('exact match ignores case, outer spaces and repeated spaces', () => {
    expect(compareAnswer('  Huis ', 'huis').exact).toBe(true);
    expect(isExactAnswer('de  kat', 'De kat')).toBe(true);
    expect(isExactAnswer('huiz', 'huis')).toBe(false);
  });

  test('marks a wrong, a missing and an extra letter', () => {
    expect(show('huiz', 'huis')).toBe('[hui]![z]');
    expect(show('hus', 'huis')).toBe('[hu]+[i][s]');
    expect(show('huiss', 'huis')).toBe('[huis]-[s]');
  });

  test('an empty answer shows the whole word as missing', () => {
    expect(show('', 'huis')).toBe('+[huis]');
  });

  test('Persian: Arabic yeh/kaf and ZWNJ count as the same', () => {
    expect(isExactAnswer('كتاب', 'کتاب')).toBe(true);
    expect(isExactAnswer('مي\u200Cروم', 'میروم')).toBe(true);
    expect(isExactAnswer(' خانه ', 'خانه')).toBe(true);
  });

  test('Persian diff', () => {
    expect(show('خانا', 'خانه')).toBe('[خان]![ا]');
    expect(show('خنه', 'خانه')).toBe('[خ]+[ا][نه]');
  });
});
