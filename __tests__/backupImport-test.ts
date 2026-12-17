import { importText } from '@/src/backup/backup';
import { serializeBackup } from '@/src/backup/format';
import { createCard } from '@/src/db/cards';
import { createDeck, listDecks } from '@/src/db/decks';
import { initDatabase } from '@/src/db/schema';
import type { Deck } from '@/src/db/types';
import { createMemoryDb, type MemoryDb } from './helpers/memoryDb';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

type Row = { source_text: string; times_correct: number; status: string };

let db: MemoryDb;
let dutch: Deck;

beforeEach(async () => {
  db = createMemoryDb();
  await initDatabase(db);
  dutch = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
  await createCard(db, dutch.id, { sourceText: 'huis', destinationText: 'خانه' });
});

const countCards = async () =>
  (await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM cards'))!.n;

describe('importText', () => {
  test('CSV adds new cards and skips duplicates and broken rows', async () => {
    const csv = 'source,translation,example\nHuis ,خانه\nkat,گربه,De kat\nKAT,گربه\nhond,\n';
    const r = await importText(db, 'words.csv', csv, dutch);
    expect([r.added, r.skipped, r.invalid]).toEqual([1, 2, 1]);
    expect(await countCards()).toBe(2);
  });

  test('CSV needs a chosen pair', async () => {
    await expect(importText(db, 'x.csv', 'a,b', null)).rejects.toThrow(/Create or choose/);
  });

  test('JSON matches pairs by name, creates missing pairs and re-applies the archive rule', async () => {
    const json = serializeBackup([
      {
        sourceLanguage: 'dutch',
        destinationLanguage: 'persian',
        cards: [
          { sourceText: 'boom', destinationText: 'درخت', exampleText: '', timesShown: 12, timesCorrect: 11, status: 'active', createdAt: 5, updatedAt: 6 },
          { sourceText: 'fiets', destinationText: 'دوچرخه', exampleText: '', timesShown: 3, timesCorrect: 1, status: 'archived', createdAt: 5, updatedAt: 6 },
        ],
      },
      {
        sourceLanguage: 'Spanish',
        destinationLanguage: 'English',
        cards: [{ sourceText: 'gato', destinationText: 'cat', exampleText: '', timesShown: 1, timesCorrect: 1, status: 'active', createdAt: 1, updatedAt: 1 }],
      },
    ]);

    const r = await importText(db, 'backup.json', json, null);
    expect(r.added).toBe(3);
    expect(r.createdDecks).toEqual(['Spanish → English']);
    expect(await listDecks(db)).toHaveLength(2);

    const rows = await db.getAllAsync<Row>('SELECT source_text, times_correct, status FROM cards');
    const by = Object.fromEntries(rows.map((row) => [row.source_text, row]));
    expect(by.boom).toMatchObject({ times_correct: 11, status: 'archived' }); // 11 ≥ 10
    expect(by.fiets.status).toBe('active'); // only 1 correct, back to Study

    const again = await importText(db, 'backup.json', json, null);
    expect(again.added).toBe(0);
    expect(again.skipped).toBe(3);
  });

  test('a failure part-way adds nothing', async () => {
    const before = await countCards();
    const realRun = db.runAsync.bind(db);
    let inserts = 0;
    jest.spyOn(db, 'runAsync').mockImplementation((async (sql: string, ...params: unknown[]) => {
      if (sql.includes('INSERT INTO cards') && ++inserts === 2) throw new Error('disk full');
      return (realRun as (s: string, ...p: unknown[]) => Promise<unknown>)(sql, ...params);
    }) as never);
    await expect(importText(db, 'x.csv', 'a,b\nc,d\ne,f\n', dutch)).rejects.toThrow('disk full');
    jest.restoreAllMocks();
    expect(await countCards()).toBe(before);
  });
});
