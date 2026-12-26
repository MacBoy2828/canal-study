import { buildBackupJson, importText } from '@/src/backup/backup';
import { parseBackup, serializeBackup } from '@/src/backup/format';
import { createCard, deleteCard, gradeCard, restoreCard } from '@/src/db/cards';
import { createDeck } from '@/src/db/decks';
import { getDeckStep, getProgressMap, loadQueue, pickFromQueue } from '@/src/db/learning';
import { initDatabase } from '@/src/db/schema';
import { getSettings, setLearningGroupPercent } from '@/src/db/settings';
import type { Deck } from '@/src/db/types';
import { createMemoryDb, type MemoryDb } from './helpers/memoryDb';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

let db: MemoryDb;
let deck: Deck;

beforeEach(async () => {
  db = createMemoryDb();
  await initDatabase(db);
  deck = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
});

/** Adds `n` cards named w0, w1, … with increasing creation times. */
async function addCards(n: number, target: Deck = deck): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i += 1) {
    const card = await createCard(db, target.id, { sourceText: `w${i}`, destinationText: `t${i}` });
    await db.runAsync('UPDATE cards SET created_at = ? WHERE id = ?', 1000 + i, card.id);
    ids.push(card.id);
  }
  return ids;
}

const setCounters = (id: string, shown: number, correct: number) =>
  db.runAsync('UPDATE cards SET times_shown = ?, times_correct = ? WHERE id = ?', shown, correct, id);

describe('learning group in the database', () => {
  test('the group size setting defaults to 25% and saves 10/25/50 only', async () => {
    expect((await getSettings(db)).learningGroupPercent).toBe(25);
    expect(await setLearningGroupPercent(db, 50)).toBe(50);
    expect((await getSettings(db)).learningGroupPercent).toBe(50);
    expect(await setLearningGroupPercent(db, 7)).toBe(25);
  });

  test('the first group comes from existing data: wrong cards, then started, then new', async () => {
    const ids = await addCards(30);
    await setCounters(ids[25], 4, 4); // started, all right
    await setCounters(ids[28], 3, 1); // wrong twice
    await setCounters(ids[29], 2, 1); // wrong once
    const q = await loadQueue(db, deck.id, 25);
    expect(q.counts).toEqual({ learning: 20, waiting: 10, learned: 0, due: 0 });
    const joined = new Set((await getProgressMap(db, deck.id)).keys());
    expect(joined.has(ids[28]) && joined.has(ids[29]) && joined.has(ids[25])).toBe(true);
    expect(joined.has(ids[16])).toBe(true);
    expect(joined.has(ids[17])).toBe(false); // 3 places went to started cards
    expect(pickFromQueue(q)!.id).toBe(ids[28]);
  });

  test('the group and pending repeats survive a restart', async () => {
    await addCards(40);
    let q = await loadQueue(db, deck.id, 25);
    const first = pickFromQueue(q)!;
    await gradeCard(db, first.id, false, 10);
    // "Restart": everything is read again from the database.
    const before = await getProgressMap(db, deck.id);
    await initDatabase(db);
    q = await loadQueue(db, deck.id, 25);
    expect(q.state.progress).toEqual(before);
    expect(q.state.step).toBe(1);
    expect(q.state.lastCardId).toBe(first.id);
    expect(q.state.progress.get(first.id)).toMatchObject({ streak: 0 });
    expect(q.state.progress.get(first.id)!.dueStep).toBeGreaterThanOrEqual(6);
  });

  test('a wrong card comes back after 5-8 other cards in real study', async () => {
    await addCards(120);
    const shown: string[] = [];
    let wrongId: string | null = null;
    for (let i = 0; i < 40; i += 1) {
      const card = pickFromQueue(await loadQueue(db, deck.id, 25))!;
      shown.push(card.id);
      const wrong = i === 3;
      if (wrong) wrongId = card.id;
      await gradeCard(db, card.id, !wrong, 10);
    }
    const back = shown.indexOf(wrongId!, 4);
    expect(back - 3 - 1).toBeGreaterThanOrEqual(5);
    expect(back - 3 - 1).toBeLessThanOrEqual(8);
    for (let i = 1; i < shown.length; i += 1) expect(shown[i]).not.toBe(shown[i - 1]);
  });

  test('3 right in a row: learned, and a waiting card takes the place', async () => {
    const ids = await addCards(25);
    await loadQueue(db, deck.id, 25);
    for (let i = 0; i < 3; i += 1) await gradeCard(db, ids[0], true, 10);
    const q = await loadQueue(db, deck.id, 25);
    expect(q.state.progress.get(ids[0])).toMatchObject({ stage: 'learned', level: 0 });
    expect(q.counts).toEqual({ learning: 20, waiting: 4, learned: 1, due: 0 });
    expect(q.state.progress.has(ids[20])).toBe(true);
  });

  test('archived, deleted and restored cards', async () => {
    const ids = await addCards(25);
    await loadQueue(db, deck.id, 25);
    // Archive rule still applies: 1 correct answer archives with N = 1.
    const archived = await gradeCard(db, ids[0], true, 1);
    expect(archived!.status).toBe('archived');
    await deleteCard(db, ids[1]);
    let q = await loadQueue(db, deck.id, 25);
    expect(q.counts).toEqual({ learning: 20, waiting: 3, learned: 0, due: 0 });
    expect(q.state.progress.has(ids[1])).toBe(false);
    // A restored card starts over as waiting.
    await restoreCard(db, ids[0]);
    q = await loadQueue(db, deck.id, 25);
    expect(q.state.progress.has(ids[0])).toBe(false);
    expect(q.counts.waiting).toBe(4);
  });

  test('a wrong answer on a learned card brings it back, even over the group size', async () => {
    const ids = await addCards(20);
    await loadQueue(db, deck.id, 25);
    for (let i = 0; i < 3; i += 1) await gradeCard(db, ids[0], true, 10);
    await createCard(db, deck.id, { sourceText: 'extra', destinationText: 'x' });
    let q = await loadQueue(db, deck.id, 25);
    expect(q.counts).toEqual({ learning: 20, waiting: 0, learned: 1, due: 0 });
    await gradeCard(db, ids[0], false, 10);
    q = await loadQueue(db, deck.id, 25);
    expect(q.counts.learning).toBe(21);
  });

  test('nothing ready: the nearest card is still shown', async () => {
    const ids = await addCards(2);
    await loadQueue(db, deck.id, 25);
    await gradeCard(db, ids[0], true, 10);
    await gradeCard(db, ids[1], true, 10);
    const q = await loadQueue(db, deck.id, 25);
    expect(pickFromQueue(q)!.id).toBe(ids[0]);
  });
});

describe('learning state in backups', () => {
  test('export and import keep the group, with repeats relative to the pair', async () => {
    const ids = await addCards(25);
    await loadQueue(db, deck.id, 25);
    await gradeCard(db, ids[0], false, 10); // due in 6-9
    for (let i = 0; i < 3; i += 1) await gradeCard(db, ids[1], true, 10); // learned
    const { text } = await buildBackupJson(db);
    const cards = parseBackup(text).decks[0].cards;
    const w0 = cards.find((c) => c.sourceText === 'w0')!;
    const w1 = cards.find((c) => c.sourceText === 'w1')!;
    const w24 = cards.find((c) => c.sourceText === 'w24')!;
    expect(w0.learning).toMatchObject({ stage: 'learning', streak: 0 });
    expect(w0.learning!.dueIn).toBeGreaterThanOrEqual(2);
    expect(w0.learning!.dueIn).toBeLessThanOrEqual(5);
    expect(w1.learning).toMatchObject({ stage: 'learned', level: 0 });
    expect(w24.learning).toBeUndefined(); // waiting

    const phone = createMemoryDb();
    await initDatabase(phone);
    const r = await importText(phone, 'backup.json', text, null);
    expect(r.added).toBe(25);
    const newDeck = (await phone.getFirstAsync<{ id: string }>('SELECT id FROM decks'))!.id;
    const q = await loadQueue(phone, newDeck, 25);
    expect(q.counts).toEqual({ learning: 20, waiting: 4, learned: 1, due: 0 });
    const imported = await phone.getFirstAsync<{ due_step: number }>(
      `SELECT p.due_step FROM card_progress p JOIN cards c ON c.id = p.card_id WHERE c.source_text = 'w0'`
    );
    expect(imported!.due_step).toBe((await getDeckStep(phone, newDeck)).step + w0.learning!.dueIn!);
  });

  test('old backups without learning state still import: cards wait for a place', async () => {
    const json = serializeBackup([
      {
        sourceLanguage: 'Spanish',
        destinationLanguage: 'English',
        cards: [
          { sourceText: 'gato', destinationText: 'cat', exampleText: '', timesShown: 2, timesCorrect: 1, status: 'active', createdAt: 1, updatedAt: 1 },
        ],
      },
    ]);
    const r = await importText(db, 'old.json', json, null);
    expect(r.added).toBe(1);
    expect((await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM card_progress'))!.n).toBe(0);
  });

  test('bad learning values are ignored', () => {
    const json = JSON.stringify({
      app: 'canal-study',
      format: 1,
      decks: [
        {
          sourceLanguage: 'a',
          destinationLanguage: 'b',
          cards: [
            { sourceText: 'x', destinationText: 'y', learning: { stage: 'weird' } },
            { sourceText: 'z', destinationText: 'w', learning: { stage: 'learning', streak: 9, dueIn: -4 } },
          ],
        },
      ],
    });
    const [x, z] = parseBackup(json).decks[0].cards;
    expect(x.learning).toBeUndefined();
    expect(z.learning).toEqual({ stage: 'learning', streak: 2, dueIn: 0, level: 0, dueAt: null });
  });
});

describe('upgrading an existing database', () => {
  test('adds the learning tables and keeps every card', async () => {
    const ids = await addCards(5);
    await setCounters(ids[2], 3, 1);
    // Turn the database back into the previous version's layout.
    db.raw.exec(`
      DROP TABLE card_progress;
      ALTER TABLE decks DROP COLUMN study_step;
      ALTER TABLE decks DROP COLUMN last_card_id;
      ALTER TABLE settings DROP COLUMN learning_group_percent;
    `);
    await initDatabase(db);
    const q = await loadQueue(db, deck.id, 25);
    expect(q.cards).toHaveLength(5);
    expect(q.counts.learning).toBe(5);
    expect(pickFromQueue(q)!.id).toBe(ids[2]);
    expect((await getSettings(db)).learningGroupPercent).toBe(25);
  });
});
