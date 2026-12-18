import { formatWeight, type WeightUnit } from "./units";
import type { ExerciseHistoryEntry, ExerciseProgressionSettings } from "./progression";
import { estimated1RM } from "./oneRepMax";

/**
 * A best lift typed in during onboarding ("Your best lifts"): a recent heavy set or a max.
 * Until the exercise has a logged session, the planner reads it as that exercise's only
 * history, so every algorithm starts from the lifter's real numbers. Never saved as a workout.
 */
export type StartingLift = { exerciseId?: string; exerciseName: string; weightKg: number; reps: number; enteredAtMs: number };

export const STARTING_LIFT_SESSION_ID = "starting-lift";

/** A typed best shown or counted as history is marked by its session id: "Before LogIt" wherever it shows. */
export const isBeforeLogIt = (e: { sessionId: string }): boolean => e.sessionId === STARTING_LIFT_SESSION_ID;

/** Every typed best on the settings rows. Records start from these (round 30, call C): 250 × 6 isn't a record
 * for someone who told us 315 × 5. */
export function startingLiftsFrom(rows: readonly ExerciseProgressionSettings[]): StartingLift[] {
  return rows
    .filter((r) => !r.deletedAtMs && r.startingLift && r.startingLift.weightKg > 0 && r.startingLift.reps > 0)
    .map((r) => ({ ...r.startingLift!, exerciseId: r.exerciseId, exerciseName: r.exerciseName }));
}

/** The typed best for a lift, by name. */
export const startingLiftFor = (lifts: readonly StartingLift[], name: string): StartingLift | undefined =>
  lifts.find((l) => l.exerciseName.trim().toLowerCase() === name.trim().toLowerCase() && l.weightKg > 0 && l.reps > 0);

/** Reps the converted set leaves in the tank, for algorithms that repeat last session's sets. */
const WORKING_SET_RIR = 3;

/**
 * The history entry a starting lift stands in for. Estimate-based algorithms (LogIt Adaptive,
 * waves, plugins) get the set as entered. Linear-style ones add a rep to last session's sets,
 * which is too much after a max, so they get a working set at `workingReps` instead.
 */
export function startingLiftEntry(lift: StartingLift, opts: { workingReps?: number } = {}): ExerciseHistoryEntry {
  let { weightKg: weight, reps } = lift;
  if (opts.workingReps) {
    reps = opts.workingReps;
    const raw = estimated1RM(lift.weightKg, lift.reps) / (1 + (reps + WORKING_SET_RIR) / 30);
    weight = Math.max(0, Math.floor(raw / 2.5) * 2.5);
  }
  return {
    sessionId: STARTING_LIFT_SESSION_ID,
    performedAtMs: lift.enteredAtMs,
    sets: [{ id: STARTING_LIFT_SESSION_ID, weight, reps, completed: true, setType: "normal", orderIndex: 0 }],
  };
}

/** "Planned from the best lift you entered: 150 kg × 5." */
export function startingLiftLine(lift: StartingLift, u: WeightUnit = "kg"): string {
  return `Planned from the best lift you entered: ${formatWeight(lift.weightKg, u)} × ${lift.reps}. Once you've logged this exercise, your own sets take over.`;
}

/**
 * History (newest first) with the typed best in its place in time, for the strength estimate only: the
 * planner holds it for the same window the on-screen estimate does (the newest four sessions within six weeks).
 */
export function withBeforeLogIt(newestFirst: ExerciseHistoryEntry[], entry?: ExerciseHistoryEntry | null): ExerciseHistoryEntry[] {
  return entry ? [...newestFirst, entry].sort((a, b) => b.performedAtMs - a.performedAtMs) : newestFirst;
}
