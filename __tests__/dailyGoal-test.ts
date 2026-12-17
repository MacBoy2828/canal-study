import { initDatabase } from '@/src/db/schema';
import { getSettings, setDailyGoal } from '@/src/db/settings';
import { clampDailyGoal, goalProgress, justReachedGoal } from '@/src/study/dailyGoal';
import { createMemoryDb } from './helpers/memoryDb';

describe('daily goal', () => {
  test('clamps to 5–200 in steps of 5', () => {
    expect([0, 3, 7, 20, 22, 23, 199, 500, NaN].map(clampDailyGoal)).toEqual([
      5, 5, 5, 20, 20, 25, 200, 200, 20,
    ]);
  });

  test('progress share and the moment the goal is reached', () => {
    expect(goalProgress(5, 20)).toBe(0.25);
    expect(goalProgress(30, 20)).toBe(1);
    expect(justReachedGoal(19, 20, 20)).toBe(true);
    expect(justReachedGoal(20, 21, 20)).toBe(false);
    expect(justReachedGoal(10, 11, 20)).toBe(false);
  });

  test('stored in settings: defaults to 20 on an existing database, saved clamped', async () => {
    const db = createMemoryDb();
    await initDatabase(db);
    db.raw.exec('ALTER TABLE settings DROP COLUMN daily_goal'); // as before this version
    await initDatabase(db);
    expect((await getSettings(db)).dailyGoal).toBe(20);
    expect(await setDailyGoal(db, 33)).toBe(35);
    expect((await getSettings(db)).dailyGoal).toBe(35);
  });
});
