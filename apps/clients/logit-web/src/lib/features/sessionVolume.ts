import type { WorkoutSession } from "@logit/core/domain/workout";
import { loggedExercises } from "@logit/core/domain/loggedSets";

/** Working sets only: weight × reps, from every block that logs sets (a Weight finder's jumps too).
 * Bodyweight work without added load counts as 0. */
export function sessionVolumeKg(s: WorkoutSession): number {
  let kg = 0;
  for (const ex of loggedExercises(s)) {
    for (const set of ex.sets) {
      if (set.setType && set.setType !== "normal") continue;
      if (set.completed === false) continue;
      kg += (set.weight || 0) * (set.reps || 0);
    }
  }
  return kg;
}
