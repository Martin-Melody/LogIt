import { getExerciseHistory } from "./getExerciseHistory";
import { estimated1RM } from "../../domain/oneRepMax";
import { nowMs } from "../../domain/time";
import { isBeforeLogIt } from "../../domain/startingLift";
import { setStrengthKg, strengthEstimate } from "../../domain/strengthEstimate";
import { isBetterSet } from "../../domain/sessionHistory";
import type { SetEntry } from "../../domain/workout";
import type { ProgressionDeps } from "./deps";

type Lift = { weight: number; reps: number };

export type ExerciseStats = {
  /** True for an assisted lift, where the lighter number is the better one. */
  assisted: boolean;
  /** The heaviest working set (most reps at that weight). Records are judged on it. */
  bestSet: Lift | null;
  /** The set showing the most strength (highest estimated 1RM): what "Best set" means on screen. 85 × 7
   * beats a hard 87.5 × 3 (agent round 23; Martin 2026-12-01). */
  strongestSet: Lift | null;
  /** Highest estimated 1RM (Epley) across any working set in history, or null with no history. */
  bestEstimated1RM: number | null;
  /** How strong they are now: the same estimate every plan comes from (concept audit #2), or null. */
  currentEstimateKg: number | null;
  totalSessions: number;
  lastPerformedMs: number | null;
  /** The best lift typed in at setup, when there is one (round 30, call C). It counts for the sets above
   * and the estimate; these say which of them it is. */
  beforeLogIt: Lift | null;
  bestSetBeforeLogIt: boolean;
  strongestSetBeforeLogIt: boolean;
  estimateBeforeLogIt: boolean;
  /** The strongest set actually logged, with when, for "Best set in LogIt". */
  strongestInLogIt: (Lift & { performedAtMs: number }) | null;
};

const lift = (s: Lift): Lift => ({ weight: s.weight, reps: s.reps });

export async function getExerciseStats(
  exercise: { id?: string; name: string },
  deps: Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo"> & Partial<Pick<ProgressionDeps, "progressionRepo">>,
): Promise<ExerciseStats> {
  const { history, exerciseData } = await getExerciseHistory(exercise, deps, { beforeLogIt: true });
  const assisted = exerciseData?.exerciseType === "assisted";
  const heavier = (a: Lift, b: Lift) => isBetterSet(a, b, assisted);
  // An estimated max of the help means nothing, so an assisted lift's strongest set is its best.
  const stronger = (a: Lift, b: Lift) => (assisted ? heavier(a, b) : estimated1RM(a.weight, a.reps) > estimated1RM(b.weight, b.reps));
  const typedEntry = history.find(isBeforeLogIt) ?? null;
  const logged = history.filter((h) => !isBeforeLogIt(h));
  const typed = typedEntry?.sets[0] ? lift(typedEntry.sets[0]) : null;

  const working = (h: { sets: SetEntry[] }) => h.sets.filter((s) => s.setType === "normal" || !s.setType);
  const loggedSets = logged.flatMap((h) => working(h).map((s) => ({ ...lift(s), performedAtMs: h.performedAtMs })));
  const loggedBest = loggedSets.length ? loggedSets.reduce((best, s) => (heavier(s, best) ? s : best)) : null;
  const loggedStrongest = loggedSets.length ? loggedSets.reduce((best, s) => (stronger(s, best) ? s : best)) : null;

  // A later real lift that beats the typed one takes over; a tie stays with what was logged.
  const bestSetBeforeLogIt = !!typed && (!loggedBest || heavier(typed, loggedBest));
  const strongestSetBeforeLogIt = !!typed && (!loggedStrongest || stronger(typed, loggedStrongest));
  const bestSet = bestSetBeforeLogIt ? typed : loggedBest ? lift(loggedBest) : null;
  const strongestSet = strongestSetBeforeLogIt ? typed : loggedStrongest ? lift(loggedStrongest) : null;

  // The typed best counts like a session: it holds for the estimate's window, then the logged sets take over.
  const estimate = history.length ? strengthEstimate([...history].reverse(), nowMs()) : null;

  // The strongest working set by the shared per-set estimate, effort counted (typed best included).
  const bestKg = Math.max(0, ...history.flatMap((h) => working(h).map(setStrengthKg)));

  return {
    assisted,
    bestSet,
    strongestSet,
    bestEstimated1RM: bestKg ? Math.round(bestKg * 10) / 10 : null,
    currentEstimateKg: estimate?.kg ?? null,
    totalSessions: logged.length,
    lastPerformedMs: logged.at(-1)?.performedAtMs ?? null,
    beforeLogIt: typed,
    bestSetBeforeLogIt,
    strongestSetBeforeLogIt,
    estimateBeforeLogIt: !!typedEntry && estimate?.from.performedAtMs === typedEntry.performedAtMs,
    strongestInLogIt: loggedStrongest,
  };
}
