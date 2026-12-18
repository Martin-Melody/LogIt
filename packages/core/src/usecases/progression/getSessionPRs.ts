import { loggedExercises } from "../../domain/loggedSets";
import type { WorkoutSession } from "../../domain/workout";
import { bestWorkingSet, isBetterSet } from "../../domain/sessionHistory";
import { getExerciseStats } from "./getExerciseStats";
import type { ProgressionDeps } from "./deps";

export type SessionPR = {
  exerciseName: string;
  exerciseId?: string;
  weight: number;
  reps: number;
  /** "weight" = heaviest ever, "reps" = most reps at that weight, "first" = debut. */
  kind: "weight" | "reps" | "first";
};

/**
 * Personal records set in this (not-yet-saved) session — compares each
 * exercise's best working set against its stored history. Emotional payload
 * for the finish screen; also usable by a "PRs" widget.
 */
export async function getSessionPRs(
  session: WorkoutSession,
  // With progressionRepo, a best lift typed in at setup counts as the one to beat (round 30, call C).
  deps: Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo"> & Partial<Pick<ProgressionDeps, "progressionRepo">>,
): Promise<SessionPR[]> {
  const prs: SessionPR[] = [];

  for (const ex of loggedExercises(session)) {
    const stats = await getExerciseStats({ id: ex.exerciseId, name: ex.exerciseName }, deps);
    const best = bestWorkingSet(ex.sets, stats.assisted);
    if (!best) continue;
    const prev = stats.bestSet;
    const base = { exerciseName: ex.exerciseName, exerciseId: ex.exerciseId, ...best };

    if (!prev) prs.push({ ...base, kind: "first" });
    else if (isBetterSet(best, prev, stats.assisted)) prs.push({ ...base, kind: best.weight === prev.weight ? "reps" : "weight" });
  }

  return prs;
}
