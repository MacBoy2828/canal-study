import { createCard, gradeCard } from '@/src/db/cards';
import { createDeck } from '@/src/db/decks';
import { initDatabase } from '@/src/db/schema';
import { accuracyLabel, getHardestCards, getPairStats, totalStats } from '@/src/db/stats';
import { createMemoryDb } from './helpers/memoryDb';

async function answer(db: ReturnType<typeof createMemoryDb>, id: string, pattern: string) {
  for (const ch of pattern) await gradeCard(db, id, ch === '+', 3);
}

test('pair stats, totals and hardest cards', async () => {
  const db = createMemoryDb();
  await initDatabase(db);
  const nl = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
  const es = await createDeck(db, { sourceLanguage: 'Spanish', destinationLanguage: 'English' });
  await createDeck(db, { sourceLanguage: 'Empty', destinationLanguage: 'Pair' });

  const add = (deckId: string, sourceText: string) =>
    createCard(db, deckId, { sourceText, destinationText: sourceText + '?' });
  const huis = await add(nl.id, 'huis'); // + + +  → archived after 3 correct
  const kat = await add(nl.id, 'kat'); //   - - +  → 33%
  const boom = await add(nl.id, 'boom'); // - + - + → 50%
  const fiets = await add(nl.id, 'fiets'); // -   → only one answer, not listed
  await add(nl.id, 'nieuw'); //              never answered
  const gato = await add(es.id, 'gato'); // + -
  await answer(db, huis.id, '+++');
  await answer(db, kat.id, '--+');
  await answer(db, boom.id, '-+-+');
  await answer(db, fiets.id, '-');
  await answer(db, gato.id, '+-');

  const pairs = await getPairStats(db);
  const byName = Object.fromEntries(pairs.map((p) => [p.sourceLanguage, p]));
  expect(pairs).toHaveLength(3);
  expect(byName.Dutch).toMatchObject({ active: 4, archived: 1, answered: 11, correct: 6 });
  expect(byName.Spanish).toMatchObject({ active: 1, archived: 0, answered: 2, correct: 1 });
  expect(byName.Empty).toMatchObject({ active: 0, archived: 0, answered: 0, correct: 0 });
  expect(totalStats(pairs)).toEqual({ active: 5, archived: 1, answered: 13, correct: 7 });

  const hardest = await getHardestCards(db, nl.id);
  expect(hardest.map((c) => c.sourceText)).toEqual(['kat', 'boom']);
  expect(await getHardestCards(db, nl.id, 1)).toHaveLength(1);
});

test('accuracy label', () => {
  expect(accuracyLabel(0, 0)).toBeNull();
  expect(accuracyLabel(2, 3)).toBe('67%');
  expect(accuracyLabel(5, 5)).toBe('100%');
  expect(accuracyLabel(9, 2)).toBe('100%');
});
