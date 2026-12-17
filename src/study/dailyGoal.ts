/** Cards to answer per day. */
export const DEFAULT_DAILY_GOAL = 20;
export const DAILY_GOAL_MIN = 5;
export const DAILY_GOAL_MAX = 200;
export const DAILY_GOAL_STEP = 5;

export function clampDailyGoal(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DAILY_GOAL;
  const stepped = Math.round(value / DAILY_GOAL_STEP) * DAILY_GOAL_STEP;
  return Math.max(DAILY_GOAL_MIN, Math.min(DAILY_GOAL_MAX, stepped));
}

/** 0–1 share of today's goal. */
export function goalProgress(answered: number, goal: number): number {
  if (goal <= 0) return 1;
  return Math.max(0, Math.min(1, answered / goal));
}

/** True only for the answer that reaches the goal. */
export function justReachedGoal(before: number, after: number, goal: number): boolean {
  return before < goal && after >= goal;
}
