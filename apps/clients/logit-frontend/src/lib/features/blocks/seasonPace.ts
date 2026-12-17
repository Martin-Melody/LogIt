// Where a lift is heading on the day (B21, B35, B37): the goal chart's estimate and weekly gain, carried on over
// the training weeks left; easier weeks don't count, and don't slow it down.
import { liftTrend } from "@logit/core/domain/goals";
import { bigThreeNames, expectedOnDay, totalKg, trainingWeeksLeft, type MeetTotal, type SeasonView } from "@logit/core/domain/season";
import { estimatesFrom } from "@logit/core/domain/programPlan";
import type { WorkoutSession } from "@logit/core/domain/workout";

export function liftPace(sessions: WorkoutSession[], name: string, v: SeasonView | null, now = Date.now()): { now: number; perWeek: number; expected: number } | null {
  const t = liftTrend(sessions, name, now);
  if (!t) return null;
  return { now: Math.round(t.nowKg * 2) / 2, perWeek: Math.round(t.perWeekKg * 2) / 2, expected: expectedOnDay(t.nowKg, t.perWeekKg, v ? trainingWeeksLeft(v, now) : 0) };
}

/** Squat, bench and deadlift's estimated max now (F2), each when there is one; the total when all three are. */
export function bigThreeNow(sessions: WorkoutSession[], now = Date.now()): { lifts: Partial<MeetTotal>; total: number | null } {
  const names = bigThreeNames(estimatesFrom(sessions, now).keys());
  const lifts: Partial<MeetTotal> = {};
  for (const k of ["squat", "bench", "deadlift"] as const) {
    const kg = names[k] ? liftTrend(sessions, names[k], now)?.nowKg : undefined;
    if (kg) lifts[k] = Math.round(kg * 2) / 2;
  }
  return { lifts, total: lifts.squat && lifts.bench && lifts.deadlift ? totalKg(lifts as MeetTotal) : null };
}
