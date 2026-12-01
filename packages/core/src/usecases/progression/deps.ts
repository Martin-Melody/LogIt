import type { WorkoutRepo } from "../../data/workoutRepo";
import type { ProgressionRepo } from "../../data/progressionRepo";
import type { ExerciseRepo } from "../../data/exercise/exerciseRepo";
import type { AlgorithmRegistry } from "../../progression/algorithmRegistry";
import type { AnalyticsRegistry } from "../../domain/analytics";
import type { MobilityProgressionAlgorithmRegistry } from "../../domain/mobilityProgression";
import type { TrainingBlockTagRepo } from "../../data/trainingBlockTagRepo";
import type { MuscleGroupInsightAlgorithmRegistry } from "../../domain/muscleGroupInsight";
import type { BodyweightLookup } from "../../domain/bodyweight";
import type { Goal } from "../../domain/goals";
import type { ProgressionInput } from "../../domain/progression";
import type { MobilityDrill } from "../../domain/mobilityDrill";

/** Full set of repos/registries the progression usecases can draw from.
 * Each usecase only requires the subset it needs (via Pick) — callers can
 * pass this whole bag everywhere without extra wiring. */
export type ProgressionDeps = {
  workoutRepo: WorkoutRepo;
  progressionRepo: ProgressionRepo;
  exerciseRepo: ExerciseRepo;
  algorithmRegistry: AlgorithmRegistry;
  analyticsRegistry: AnalyticsRegistry;
  mobilityAlgorithmRegistry: MobilityProgressionAlgorithmRegistry;
  trainingBlockTagRepo: TrainingBlockTagRepo;
  muscleGroupInsightAlgorithmRegistry: MuscleGroupInsightAlgorithmRegistry;
  /** The lifter's bodyweight by date, for the volume of bodyweight exercises.
   * Optional: without it those exercises are charted by reps only. */
  loadBodyweight?: () => Promise<BodyweightLookup>;
  /** The lifter's goals, so a lift goal can steer that exercise's plan. Optional. */
  loadGoals?: () => Promise<Goal[]>;
  /** Eating over the last week against maintenance, when food is logged. Optional. */
  loadFood?: () => Promise<ProgressionInput["food"] | null>;
  /** Every mobility drill (built-ins, packs, your own), for areas and harder versions. Optional:
   * without it only the built-ins are known. */
  loadMobilityDrills?: () => Promise<MobilityDrill[]>;
  /** The lifter's unit. In lb, weights step by 5 lb (not 2.5 kg) unless a machine or the lifter's
   * own "smallest weight step" says otherwise. Optional: kg without it. */
  weightUnit?: () => "kg" | "lbs";
  /** What the lifter's empty bar weighs, kg (their equipment settings). For a plan that starts on it. */
  emptyBarKg?: () => number;
};
