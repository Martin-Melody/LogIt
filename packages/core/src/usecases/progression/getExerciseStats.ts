import { getExerciseHistory } from "./getExerciseHistory";
import { estimated1RM } from "../../domain/oneRepMax";
import { nowMs } from "../../domain/time";
import { strengthEstimate } from "../../progression/algorithms/adaptiveProgression";
import type { ProgressionDeps } from "./deps";

export type ExerciseStats = {
  /** The heaviest working set (most reps at that weight). Records are judged on it. */
  bestSet: { weight: number; reps: number } | null;
  /** The set showing the most strength (highest estimated 1RM): what "Best set" means on screen. 85 × 7
   * beats a hard 87.5 × 3 (agent round 23; Martin 2026-12-01). */
  strongestSet: { weight: number; reps: number } | null;
  /** Highest estimated 1RM (Epley) across any working set in history, or null with no history. */
  bestEstimated1RM: number | null;
  /** How strong they are now: the same estimate every plan comes from (concept audit #2), or null. */
  currentEstimateKg: number | null;
  totalSessions: number;
  lastPerformedMs: number | null;
};

export async function getExerciseStats(
  exercise: { id?: string; name: string },
  deps: Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo">,
): Promise<ExerciseStats> {
  const { history } = await getExerciseHistory(exercise, deps);
  if (history.length === 0) {
    return { bestSet: null, strongestSet: null, bestEstimated1RM: null, currentEstimateKg: null, totalSessions: 0, lastPerformedMs: null };
  }

  const workingSets = history.flatMap((h) =>
    h.sets.filter((s) => s.setType === "normal" || !s.setType),
  );

  const bestSet = workingSets.length
    ? workingSets.reduce((best, s) =>
        s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps) ? s : best,
      )
    : null;

  const strongestSet = workingSets.length
    ? workingSets.reduce((best, s) => (estimated1RM(s.weight, s.reps) > estimated1RM(best.weight, best.reps) ? s : best))
    : null;

  const bestEstimated1RM = workingSets.length
    ? Math.max(...workingSets.map((s) => estimated1RM(s.weight, s.reps)))
    : null;

  return {
    bestSet: bestSet ? { weight: bestSet.weight, reps: bestSet.reps } : null,
    strongestSet: strongestSet ? { weight: strongestSet.weight, reps: strongestSet.reps } : null,
    bestEstimated1RM: bestEstimated1RM ? Math.round(bestEstimated1RM * 10) / 10 : null,
    currentEstimateKg: strengthEstimate([...history].reverse(), nowMs())?.kg ?? null,
    totalSessions: history.length,
    lastPerformedMs: history[history.length - 1].performedAtMs,
  };
}
