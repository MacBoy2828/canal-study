import { createCard, gradeCard } from '@/src/db/cards';
import { createDeck } from '@/src/db/decks';
import { claimNewMilestones, getAchievedMilestones, getMilestoneStats } from '@/src/db/milestones';
import { initDatabase } from '@/src/db/schema';
import { MILESTONES, newMilestones, type MilestoneStats } from '@/src/study/milestones';
import { createMemoryDb } from './helpers/memoryDb';

process.env.TZ = 'Europe/Amsterdam';

const base: MilestoneStats = { answers: 0, bestStreak: 0, archived: 0, goalReached: false };
const ids = (stats: MilestoneStats, achieved: string[] = []) =>
  newMilestones(stats, new Set(achieved)).map((m) => m.id);

describe('milestones', () => {
  test('ids are unique', () => {
    expect(new Set(MILESTONES.map((m) => m.id)).size).toBe(MILESTONES.length);
  });

  test('earned at the threshold, not before', () => {
    expect(ids({ ...base, answers: 99 })).toEqual([]);
    expect(ids({ ...base, answers: 100 })).toEqual(['answers-100']);
    expect(ids({ ...base, bestStreak: 7, archived: 50, goalReached: true })).toEqual([
      'goal-first',
      'archived-10',
      'streak-7',
      'archived-50',
    ]);
  });

  test('already shown badges are not shown again', () => {
    expect(ids({ ...base, answers: 600 }, ['answers-100'])).toEqual(['answers-500']);
  });
});

describe('claiming badges', () => {
  test('stats come from card counters and the streak; each badge is claimed once', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    const deck = await createDeck(db, { sourceLanguage: 'Dutch', destinationLanguage: 'Persian' });
    const card = await createCard(db, deck.id, { sourceText: 'huis', destinationText: 'خانه' });
    db.raw.exec(`UPDATE cards SET times_shown = 120, times_correct = 90`); // earlier answers count
    const review = { mode: 'flashcard', direction: 'source-to-dest', durationMs: 1000 } as const;
    for (let d = 10; d <= 16; d += 1) {
      await gradeCard(db, card.id, true, 1000, review, new Date(2026, 11, d, 12));
    }

    const stats = await getMilestoneStats(db, '2026-12-16', 25, 20);
    expect(stats).toEqual({ answers: 127, archived: 0, bestStreak: 7, goalReached: true });

    const first = await claimNewMilestones(db, stats, 1000);
    expect(first.map((m) => m.id)).toEqual(['goal-first', 'answers-100', 'streak-7']);
    expect(await claimNewMilestones(db, stats, 2000)).toEqual([]);
    expect((await getAchievedMilestones(db)).get('streak-7')).toBe(1000);
  });
});
