import {
  duplicateKey,
  ImportFormatError,
  looksLikeJson,
  parseBackup,
  parseCsv,
  serializeBackup,
  serializeCsv,
  type BackupDeck,
} from '@/src/backup/format';

const triples = (cards: { sourceText: string; destinationText: string; exampleText: string }[]) =>
  cards.map((c) => [c.sourceText, c.destinationText, c.exampleText]);

describe('CSV', () => {
  test('round trip keeps Persian, commas, quotes and line breaks', () => {
    const csv = serializeCsv([
      { sourceText: 'huis', destinationText: 'خانه', exampleText: 'Het huis, groot' },
      { sourceText: 'zeggen', destinationText: 'گفتن', exampleText: 'Hij zei "ja"\nen ging' },
      { sourceText: ' padded ', destinationText: 'x', exampleText: '' },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const back = parseCsv(csv);
    expect(back.invalid).toBe(0);
    expect(triples(back.cards)).toEqual([
      ['huis', 'خانه', 'Het huis, groot'],
      ['zeggen', 'گفتن', 'Hij zei "ja"\nen ging'],
      ['padded', 'x', ''],
    ]);
  });

  test('semicolons, CRLF, no header, blank and short rows', () => {
    const r = parseCsv('a;b;c\r\n\r\nonly-one\r\nd;e\r\n');
    expect(triples(r.cards)).toEqual([
      ['a', 'b', 'c'],
      ['d', 'e', ''],
    ]);
    expect(r.invalid).toBe(1);
  });

  test('tab separated with a header row', () => {
    const r = parseCsv('Word\tMeaning\nkat\tگربه\n');
    expect(r.cards).toHaveLength(1);
    expect(r.cards[0].destinationText).toBe('گربه');
  });

  test('a first row of data is not mistaken for a header', () => {
    expect(parseCsv('hond,سگ\n').cards).toHaveLength(1);
  });

  test('an unclosed quote is an error', () => {
    expect(() => parseCsv('"abc,def\n')).toThrow(ImportFormatError);
  });
});

describe('JSON backup', () => {
  test('round trip keeps counters and archived status', () => {
    const decks: BackupDeck[] = [
      {
        sourceLanguage: 'Dutch',
        destinationLanguage: 'Persian',
        cards: [
          {
            sourceText: 'huis',
            destinationText: 'خانه',
            exampleText: '',
            timesShown: 10,
            timesCorrect: 7,
            status: 'archived',
            createdAt: 1,
            updatedAt: 2,
          },
        ],
      },
    ];
    const parsed = parseBackup(serializeBackup(decks));
    expect(parsed.invalid).toBe(0);
    expect(parsed.decks[0].cards[0]).toEqual(decks[0].cards[0]);
  });

  test('rejects files that are not a Canal Study backup', () => {
    expect(() => parseBackup('{nope')).toThrow(/not valid JSON/);
    expect(() => parseBackup('{"decks":[]}')).toThrow(/not a Canal Study backup/);
    expect(() => parseBackup('{"app":"canal-study","format":99,"decks":[]}')).toThrow(/newer version/);
  });

  test('skips broken cards and repairs impossible counters', () => {
    const parsed = parseBackup(
      JSON.stringify({
        app: 'canal-study',
        format: 1,
        decks: [
          {
            sourceLanguage: 'A',
            destinationLanguage: 'B',
            cards: [
              { sourceText: 'x' },
              { sourceText: 'y', destinationText: 'z', timesShown: 2, timesCorrect: 9, status: 'weird' },
            ],
          },
          { sourceLanguage: '', destinationLanguage: 'B', cards: [{}, {}] },
        ],
      })
    );
    expect(parsed.invalid).toBe(3);
    expect(parsed.decks[0].cards[0].timesCorrect).toBe(2);
    expect(parsed.decks[0].cards[0].status).toBe('active');
  });
});

describe('helpers', () => {
  test('duplicate key ignores case and outer spaces', () => {
    expect(duplicateKey(' Huis', 'خانه ')).toBe(duplicateKey('huis', 'خانه'));
    expect(duplicateKey('huis', 'خانه')).not.toBe(duplicateKey('huis', 'منزل'));
  });

  test('format detection by name or content', () => {
    expect(looksLikeJson('x.json', 'a,b')).toBe(true);
    expect(looksLikeJson('x.csv', '{')).toBe(false);
    expect(looksLikeJson('download', '\uFEFF  {"a":1}')).toBe(true);
    expect(looksLikeJson('download', 'a,b')).toBe(false);
  });
});
