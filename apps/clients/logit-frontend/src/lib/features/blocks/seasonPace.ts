// Where a lift is heading on the day (B21, B35, B37): the goal chart's estimate and weekly gain, carried on over
// the training weeks left; easier weeks don't count, and don't slow it down.
import { liftTrend } from "@logit/core/domain/goals";
import { expectedOnDay, trainingWeeksLeft, type SeasonView } from "@logit/core/domain/season";
import type { StartingLift } from "@logit/core/domain/startingLift";
import type { WorkoutSession } from "@logit/core/domain/workout";

export function liftPace(sessions: WorkoutSession[], name: string, v: SeasonView | null, now = Date.now(), startingLifts: StartingLift[] = []): { now: number; perWeek: number; expected: number } | null {
  const t = liftTrend(sessions, name, now, startingLifts);
  if (!t) return null;
  return { now: Math.round(t.nowKg * 2) / 2, perWeek: Math.round(t.perWeekKg * 2) / 2, expected: expectedOnDay(t.nowKg, t.perWeekKg, v ? trainingWeeksLeft(v, now) : 0) };
}
