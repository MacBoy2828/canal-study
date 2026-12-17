import { createCard, gradeCard, getCardById } from '@/src/db/cards';
import { createDeck } from '@/src/db/decks';
import { MAX_REVIEW_DURATION_MS } from '@/src/db/reviews';
import { initDatabase } from '@/src/db/schema';
import { createMemoryDb } from './helpers/memoryDb';

type ReviewRow = {
  card_id: string;
  deck_id: string;
  day: string;
  correct: number;
  mode: string;
  direction: string;
  duration_ms: number;
  archived: number;
};

async function setup() {
  const db = createMemoryDb();
  await initDatabase(db);
  const deck = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
  const card = await createCard(db, deck.id, { sourceText: 'huis', destinationText: 'خانه' });
  return { db, deck, card };
}

const review = { mode: 'typed', direction: 'dest-to-source', durationMs: 4200 } as const;

describe('study history', () => {
  test('every graded answer adds one review row', async () => {
    const { db, deck, card } = await setup();
    await gradeCard(db, card.id, false, 2, review, new Date(2026, 11, 17, 9));
    await gradeCard(db, card.id, true, 2, { ...review, durationMs: 10 * 60_000 }, new Date(2026, 11, 17, 21));
    await gradeCard(db, card.id, true, 2, review, new Date(2026, 11, 18, 8));

    const rows = await db.getAllAsync<ReviewRow>('SELECT * FROM reviews ORDER BY id');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      card_id: card.id,
      deck_id: deck.id,
      day: '2026-12-17',
      correct: 0,
      mode: 'typed',
      direction: 'dest-to-source',
      duration_ms: 4200,
      archived: 0,
    });
    // Time on one card is capped (the phone was put away).
    expect(rows[1].duration_ms).toBe(MAX_REVIEW_DURATION_MS);
    // Second correct answer reaches "archive after 2".
    expect(rows[2]).toMatchObject({ day: '2026-12-18', correct: 1, archived: 1 });
    expect((await getCardById(db, card.id))?.status).toBe('archived');
  });

  test('grading without review details writes no history', async () => {
    const { db, card } = await setup();
    await gradeCard(db, card.id, true, 10);
    expect((await db.getAllAsync('SELECT * FROM reviews')).length).toBe(0);
  });

  test('if saving the history fails, the card counters are not changed either', async () => {
    const { db, card } = await setup();
    const realRun = db.runAsync.bind(db);
    jest.spyOn(db, 'runAsync').mockImplementation((async (sql: string, ...params: unknown[]) => {
      if (sql.includes('INSERT INTO reviews')) throw new Error('disk full');
      return (realRun as (s: string, ...p: unknown[]) => Promise<unknown>)(sql, ...params);
    }) as never);
    await expect(gradeCard(db, card.id, true, 10, review)).rejects.toThrow('disk full');
    jest.restoreAllMocks();
    expect((await getCardById(db, card.id))?.timesShown).toBe(0);
  });

  test('upgrading an existing database adds the table and keeps cards; running twice is safe', async () => {
    const { db, card } = await setup();
    db.raw.exec('DROP TABLE reviews'); // as on a phone before this version
    await initDatabase(db);
    await initDatabase(db);
    expect((await getCardById(db, card.id))?.sourceText).toBe('huis');
    await gradeCard(db, card.id, true, 10, review);
    expect((await db.getAllAsync('SELECT * FROM reviews')).length).toBe(1);
  });
});
