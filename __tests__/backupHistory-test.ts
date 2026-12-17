import { buildBackupJson, importText } from '@/src/backup/backup';
import { parseBackup, parseReview } from '@/src/backup/format';
import { createCard, deleteCard, gradeCard } from '@/src/db/cards';
import { createDeck, deleteDeck } from '@/src/db/decks';
import { getStudyDays } from '@/src/db/progress';
import { initDatabase } from '@/src/db/schema';
import { createMemoryDb, type MemoryDb } from './helpers/memoryDb';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

process.env.TZ = 'Europe/Amsterdam';

type Row = { card_id: string; deck_id: string; day: string; source_text: string | null };

const review = { mode: 'typed', direction: 'dest-to-source', durationMs: 2500 } as const;
const at = (day: number, hour = 12) => new Date(2026, 11, day, hour);

/** A phone with history, including a deleted card and a deleted pair. */
async function phoneWithHistory(): Promise<MemoryDb> {
  const db = createMemoryDb();
  await initDatabase(db);
  const nl = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
  const es = await createDeck(db, { sourceLanguage: 'Spanish', destinationLanguage: 'English' });
  const huis = await createCard(db, nl.id, { sourceText: 'huis', destinationText: 'خانه' });
  const kat = await createCard(db, nl.id, { sourceText: 'kat', destinationText: 'گربه' });
  const gato = await createCard(db, es.id, { sourceText: 'gato', destinationText: 'cat' });
  await gradeCard(db, huis.id, true, 100, review, at(10));
  await gradeCard(db, kat.id, false, 100, review, at(11));
  await gradeCard(db, gato.id, true, 100, review, at(12));
  await gradeCard(db, huis.id, false, 100, review, at(13, 23));
  await deleteCard(db, kat.id);
  await deleteDeck(db, es.id);
  return db;
}

async function reviewRows(db: MemoryDb) {
  return db.getAllAsync<Row>(
    `SELECT r.card_id, r.deck_id, r.day, c.source_text
       FROM reviews r LEFT JOIN cards c ON c.id = r.card_id
      ORDER BY r.reviewed_at`
  );
}

describe('study history in JSON backups', () => {
  test('exported with cards; deleted cards and pairs keep their days', async () => {
    const db = await phoneWithHistory();
    const parsed = parseBackup((await buildBackupJson(db)).text);
    expect(parsed.decks).toHaveLength(1);
    expect(parsed.decks[0].history.map((h) => [h.day, h.sourceText ?? null, h.correct])).toEqual([
      ['2026-12-10', 'huis', true],
      ['2026-12-11', null, false], // kat was deleted
      ['2026-12-13', 'huis', false],
    ]);
    expect(parsed.otherHistory.map((h) => h.day)).toEqual(['2026-12-12']); // Spanish pair deleted
    expect(parsed.decks[0].history[0]).toMatchObject({ mode: 'typed', direction: 'dest-to-source', durationMs: 2500 });
  });

  test('restored on a new phone, linked to the cards; importing again adds nothing', async () => {
    const source = await phoneWithHistory();
    const { text } = await buildBackupJson(source);

    const phone = createMemoryDb();
    await initDatabase(phone);
    const first = await importText(phone, 'backup.json', text, null);
    expect([first.added, first.historyAdded, first.historySkipped]).toEqual([1, 4, 0]);

    const rows = await reviewRows(phone);
    expect(rows.map((r) => [r.day, r.source_text])).toEqual([
      ['2026-12-10', 'huis'],
      ['2026-12-11', null],
      ['2026-12-12', null],
      ['2026-12-13', 'huis'],
    ]);
    expect(rows[2].deck_id).toBe(''); // from the deleted pair
    expect(await getStudyDays(phone)).toEqual(await getStudyDays(source));

    const again = await importText(phone, 'backup.json', text, null);
    expect([again.added, again.historyAdded, again.historySkipped]).toEqual([0, 0, 4]);
  });

  test('importing a backup into the phone it came from adds no history', async () => {
    const db = await phoneWithHistory();
    const { text } = await buildBackupJson(db);
    const result = await importText(db, 'backup.json', text, null);
    expect([result.historyAdded, result.historySkipped]).toEqual([0, 4]);
    expect((await reviewRows(db)).length).toBe(4);
  });

  test('backups from before history (format 1, no history) still import', async () => {
    const phone = createMemoryDb();
    await initDatabase(phone);
    const old = JSON.stringify({
      app: 'canal-study',
      format: 1,
      decks: [{ sourceLanguage: 'A', destinationLanguage: 'B', cards: [{ sourceText: 'x', destinationText: 'y' }] }],
    });
    const result = await importText(phone, 'old.json', old, null);
    expect([result.added, result.historyAdded]).toEqual([1, 0]);
  });

  test('history entries are checked when read', () => {
    expect(parseReview({ correct: true })).toBeNull(); // no time
    expect(parseReview({ at: Date.UTC(2026, 11, 17, 23, 30), correct: 1, mode: 'weird', durationMs: 999999 })).toEqual({
      at: Date.UTC(2026, 11, 17, 23, 30),
      day: '2026-12-18', // local (Amsterdam) day when none is given
      correct: true,
      mode: 'flashcard',
      direction: 'source-to-dest',
      durationMs: 60000,
      archived: false,
    });
    const parsed = parseBackup(
      JSON.stringify({ app: 'canal-study', format: 1, decks: [{ sourceLanguage: 'A', destinationLanguage: 'B', cards: [], history: [{ at: 5 }, 'x'] }] })
    );
    expect([parsed.decks[0].history.length, parsed.invalidHistory]).toEqual([1, 1]);
  });
});
