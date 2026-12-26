import { buildBackupJson, importText } from '@/src/backup/backup';
import { parseBackup } from '@/src/backup/format';
import { createDeck, getDeckById, listDecks, setQuestionDirection } from '@/src/db/decks';
import { initDatabase } from '@/src/db/schema';
import type { Deck, Flashcard } from '@/src/db/types';
import { drawPrompt } from '@/src/study/buildPrompt';
import {
  directionLabel,
  languageCode,
  shortDirectionLabel,
  pickStudyMode,
  sanitizeQuestionDirection,
  type QuestionDirection,
} from '@/src/study/questionDirection';
import type { StudyFormat } from '@/src/study/studyFormat';
import { createMemoryDb } from './helpers/memoryDb';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-sharing', () => ({}));

const deck = (questionDirection: QuestionDirection): Deck => ({
  id: 'd',
  sourceLanguage: 'Dutch',
  destinationLanguage: 'Persian',
  questionDirection,
  createdAt: 0,
  updatedAt: 0,
});

const card = (source: string, dest: string): Flashcard => ({
  id: source,
  deckId: 'd',
  sourceText: source,
  destinationText: dest,
  exampleText: '',
  timesShown: 0,
  timesCorrect: 0,
  status: 'active',
  createdAt: 0,
  updatedAt: 0,
});

const pool = [
  card('huis', 'خانه'),
  card('kat', 'گربه'),
  card('hond', 'سگ'),
  card('boom', 'درخت'),
  card('fiets', 'دوچرخه'),
];

const only = (format: StudyFormat) => ({
  flashcard: format === 'flashcard' ? 1 : 0,
  choice: format === 'choice' ? 1 : 0,
  typed: format === 'typed' ? 1 : 0,
});

describe('question direction', () => {
  test('labels use the pair’s own language names', () => {
    expect(directionLabel(deck('mix'), 'source-to-dest')).toBe('Dutch → Persian');
    expect(directionLabel(deck('mix'), 'dest-to-source')).toBe('Persian → Dutch');
    expect(directionLabel(deck('mix'), 'mix')).toBe('Mix');
  });

  test('the Study pill uses short labels that never wrap', () => {
    expect(shortDirectionLabel(deck('mix'), 'source-to-dest')).toBe('NL → FA');
    expect(shortDirectionLabel(deck('mix'), 'dest-to-source')).toBe('FA → NL');
    expect(shortDirectionLabel(deck('mix'), 'mix')).toBe('Mix');
    expect(languageCode('Klingon')).toBe('KLI');
    expect(languageCode('فارسی')).toBe('FA');
  });

  test('unknown values mean Mix', () => {
    expect(sanitizeQuestionDirection(undefined)).toBe('mix');
    expect(sanitizeQuestionDirection('sideways')).toBe('mix');
    expect(sanitizeQuestionDirection('dest-to-source')).toBe('dest-to-source');
  });

  test('a fixed direction always asks that side; Mix asks both', () => {
    for (const r of [0, 0.3, 0.7, 0.99]) {
      expect(pickStudyMode('source-to-dest', () => r)).toBe('source-to-dest');
      expect(pickStudyMode('dest-to-source', () => r)).toBe('dest-to-source');
    }
    expect(pickStudyMode('mix', () => 0.2)).toBe('source-to-dest');
    expect(pickStudyMode('mix', () => 0.8)).toBe('dest-to-source');
  });

  test.each(['flashcard', 'choice', 'typed'] as const)(
    'applies to %s prompts',
    (format) => {
      for (let i = 0; i < 50; i += 1) {
        const nlFa = drawPrompt(i, pool[0], deck('source-to-dest'), pool, only(format));
        expect(nlFa.format).toBe(format);
        expect([nlFa.prompt, nlFa.answer, nlFa.promptLabel]).toEqual(['huis', 'خانه', 'Dutch']);
        expect(nlFa.answerRtl).toBe(true);

        const faNl = drawPrompt(i, pool[0], deck('dest-to-source'), pool, only(format));
        expect([faNl.prompt, faNl.answer, faNl.promptLabel]).toEqual(['خانه', 'huis', 'Persian']);
        expect(faNl.promptRtl).toBe(true);
        if (format === 'choice') {
          // Options are in the answer's language.
          expect(nlFa.options).toContain('خانه');
          expect(nlFa.options!.every((o) => /[\u0600-\u06FF]/.test(o))).toBe(true);
          expect(faNl.options).toContain('huis');
          expect(faNl.options!.every((o) => /^[a-z]+$/.test(o))).toBe(true);
        }
      }
    }
  );

  test('Mix asks both sides over many cards', () => {
    const sides = new Set<string>();
    for (let i = 0; i < 100; i += 1) sides.add(drawPrompt(i, pool[0], deck('mix'), pool, only('flashcard')).mode);
    expect(sides).toEqual(new Set(['source-to-dest', 'dest-to-source']));
  });
});

describe('saved per pair', () => {
  test('new pairs use Mix; each pair keeps its own direction', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    const nl = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    const es = await createDeck(db, { sourceLanguage: 'Spanish', destinationLanguage: 'English' });
    expect(nl.questionDirection).toBe('mix');
    await setQuestionDirection(db, nl.id, 'dest-to-source');
    expect((await getDeckById(db, nl.id))!.questionDirection).toBe('dest-to-source');
    expect((await getDeckById(db, es.id))!.questionDirection).toBe('mix');
    // Restart: the setting is read back from the database.
    await initDatabase(db);
    expect((await getDeckById(db, nl.id))!.questionDirection).toBe('dest-to-source');
  });

  test('older databases get Mix for every pair', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    db.raw.exec('ALTER TABLE decks DROP COLUMN question_direction');
    await initDatabase(db);
    expect((await listDecks(db))[0].questionDirection).toBe('mix');
  });

  test('JSON backups carry the direction to a new phone; old backups mean Mix', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    const nl = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    await setQuestionDirection(db, nl.id, 'source-to-dest');
    const { text } = await buildBackupJson(db);
    expect(parseBackup(text).decks[0].questionDirection).toBe('source-to-dest');

    const phone = createMemoryDb();
    await initDatabase(phone);
    await importText(phone, 'b.json', text, null);
    expect((await listDecks(phone))[0].questionDirection).toBe('source-to-dest');

    const old = JSON.stringify({
      app: 'canal-study',
      format: 1,
      decks: [{ sourceLanguage: 'a', destinationLanguage: 'b', cards: [] }],
    });
    expect(parseBackup(old).decks[0].questionDirection).toBe('mix');
  });
});
