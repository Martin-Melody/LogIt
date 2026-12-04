// Where a lift is heading on the day (B21, B35, B37): today's estimate plus its recent weekly gain for each
// training week left; easier weeks don't count, and don't slow it down.
import { estimatesFrom } from "@logit/core/domain/programPlan";
import { expectedOnDay, trainingWeeksLeft, type SeasonView } from "@logit/core/domain/season";
import type { WorkoutSession } from "@logit/core/domain/workout";

const WEEK = 7 * 86_400_000;

export function liftPace(sessions: WorkoutSession[], name: string, v: SeasonView | null, now = Date.now()): { now: number; perWeek: number; expected: number } | null {
  const key = name.trim().toLowerCase();
  const nowE = estimatesFrom(sessions, now).get(key);
  if (!nowE) return null;
  const then = estimatesFrom(sessions.filter((s) => s.startedAtMs < now - 4 * WEEK), now - 4 * WEEK).get(key);
  const perWeek = then ? Math.max(0, (nowE - then) / 4) : 0;
  return { now: Math.round(nowE * 2) / 2, perWeek: Math.round(perWeek * 2) / 2, expected: expectedOnDay(nowE, perWeek, v ? trainingWeeksLeft(v, now) : 0) };
}
