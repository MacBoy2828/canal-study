/** Small badges for reaching study milestones. Each is shown once. */
export type MilestoneKind = 'answers' | 'streak' | 'archived' | 'goal';

export type Milestone = {
  id: string;
  kind: MilestoneKind;
  threshold: number;
  title: string;
  description: string;
};

export type MilestoneStats = {
  /** Answers ever given (card counters). */
  answers: number;
  /** Best streak in days. */
  bestStreak: number;
  /** Cards in the Archive now. */
  archived: number;
  /** Today's answers reached the daily goal. */
  goalReached: boolean;
};

const answers = (n: number): Milestone => ({
  id: `answers-${n}`,
  kind: 'answers',
  threshold: n,
  title: `${n.toLocaleString('en-US')} cards`,
  description: `Answered ${n.toLocaleString('en-US')} cards`,
});
const streak = (n: number): Milestone => ({
  id: `streak-${n}`,
  kind: 'streak',
  threshold: n,
  title: `${n}-day streak`,
  description: `Studied ${n} days in a row`,
});
const archived = (n: number): Milestone => ({
  id: `archived-${n}`,
  kind: 'archived',
  threshold: n,
  title: `${n} words learned`,
  description: `${n} words moved to the Archive`,
});

/** In the order they are usually earned. */
export const MILESTONES: readonly Milestone[] = [
  { id: 'goal-first', kind: 'goal', threshold: 1, title: 'First goal', description: 'Reached your daily goal' },
  answers(100),
  archived(10),
  streak(7),
  answers(500),
  archived(50),
  answers(1000),
  streak(30),
  archived(100),
  archived(250),
  streak(100),
];

export function isEarned(milestone: Milestone, stats: MilestoneStats): boolean {
  switch (milestone.kind) {
    case 'answers':
      return stats.answers >= milestone.threshold;
    case 'streak':
      return stats.bestStreak >= milestone.threshold;
    case 'archived':
      return stats.archived >= milestone.threshold;
    case 'goal':
      return stats.goalReached;
  }
}

/** Milestones earned now that were not shown before, in list order. */
export function newMilestones(stats: MilestoneStats, achieved: ReadonlySet<string>): Milestone[] {
  return MILESTONES.filter((m) => !achieved.has(m.id) && isEarned(m, stats));
}
