// One lift's history from sessions, oldest first (what progression, goals and seasons read).
import { workoutWeek, type CardioBlockData, type CardioInterval, type WorkoutSession } from "./workout";
import { loggedExercises } from "./loggedSets";
import { isEasierWeek } from "./weekTypes";
import type { ExerciseHistoryEntry } from "./progression";
import { startingLiftEntry, startingLiftFor, withBeforeLogIt, type StartingLift } from "./startingLift";
import { strengthEstimate } from "./strengthEstimate";

/** excludeSessionId: the session being logged right now. includeExcluded: also sessions marked "Exclude from
 * progression" and lighter sets (goals count a real set wherever it was done). */
export function exerciseHistoryFrom(
  sessions: readonly WorkoutSession[],
  exercise: { id?: string; name: string },
  opts: { excludeSessionId?: string; includeExcluded?: boolean } = {},
): ExerciseHistoryEntry[] {
  return sessions
    // A deload week's sets are lighter on purpose: not "last time", and not a step back.
    .filter((session) => (opts.includeExcluded || (!session.excludeFromProgression && !isEasierWeek(workoutWeek(session)))) && session.id !== opts.excludeSessionId)
    .flatMap((session) => {
      // Every set of this lift that session, whichever block logged it (Phase 6.1): a normal
      // exercise, or a plugin block whose entries count as sets.
      const all = loggedExercises(session);
      const lower = exercise.name.toLowerCase();
      const matches = all.map((e, i) => ({ e, i })).filter(({ e }) => (exercise.id && e.exerciseId === exercise.id) || e.exerciseName.toLowerCase() === lower);
      if (matches.length === 0) return [];
      const sessionPosition = matches[0]!.i;
      // A set that was planned but never done (no reps, not ticked) isn't history,
      // and an exercise with nothing done that session (skipped) isn't either —
      // otherwise skipping it once wiped its plan back to 0kg.
      // Sets done without the kit the plan counted on (a forgotten pin, 6.15) aren't a step back,
      // and nor are sets planned lighter on purpose (domain/lighter.ts), except where every set counts.
      const done = matches.flatMap(({ e }) => e.sets).filter((s) => (s.completed || s.reps > 0) && !s.withoutKit?.length && (opts.includeExcluded || !s.lighter));
      if (done.length === 0) return [];
      return [{
        sessionId: session.id,
        performedAtMs: session.endedAtMs ?? session.startedAtMs,
        sets: done,
        sessionPosition,
        ...(matches.some(({ e }) => e.from) ? { from: matches.find(({ e }) => e.from)!.e.from } : {}),
        ...(isEasierWeek(workoutWeek(session)) ? { easierWeek: true as const } : {}),
      } satisfies ExerciseHistoryEntry];
    })
    .sort((a, b) => a.performedAtMs - b.performedAtMs); // oldest first
}

/** How strong this lifter is on a lift now, kg: the estimate every plan is made from, with a best typed at setup
 * standing in for a session (until real ones replace it). Null with nothing to read. */
export function liftStrengthNow(sessions: readonly WorkoutSession[], name: string, now: number, startingLifts: readonly StartingLift[] = []): number | null {
  const typed = startingLiftFor(startingLifts, name);
  const history = withBeforeLogIt(exerciseHistoryFrom(sessions, { name }).reverse(), typed ? startingLiftEntry(typed) : null);
  return strengthEstimate(history, now)?.kg ?? null;
}

/** Last time's intervals of a cardio activity (by name), in order: the "Previous" column of a weighted
 * sled push. Only finished workouts with something logged count; the one being logged is left out. */
export function lastCardioIntervals(sessions: readonly WorkoutSession[], activityName: string, excludeSessionId?: string): CardioInterval[] {
  const name = activityName.trim().toLowerCase();
  let best: { at: number; ivs: CardioInterval[] } | null = null;
  for (const s of sessions) {
    if (s.id === excludeSessionId || s.endedAtMs == null) continue;
    const ivs = s.blocks
      .filter((b) => b.type === "cardio" && (b.data as CardioBlockData).activityName.trim().toLowerCase() === name)
      .flatMap((b) => [...(b.data as CardioBlockData).intervals].sort((a, c) => a.orderIndex - c.orderIndex))
      .filter((iv) => (iv.distanceM ?? 0) > 0 || (iv.durationMs ?? 0) > 0);
    if (ivs.length && (!best || s.endedAtMs > best.at)) best = { at: s.endedAtMs, ivs };
  }
  return best?.ivs ?? [];
}
