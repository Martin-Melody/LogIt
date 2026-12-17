import { exerciseHistoryFrom } from "../../domain/exerciseHistory";
import type { ExerciseHistoryEntry } from "../../domain/progression";
import type { Exercise } from "../../domain/exercise";
import type { ProgressionDeps } from "./deps";
import { getExerciseProgressionSettings } from "./exerciseProgressionSettings";
import { startingLiftEntry } from "../../domain/startingLift";

export type ExerciseHistoryResult = {
  history: ExerciseHistoryEntry[]; // oldest first
  exerciseData: Exercise | null;
};

export async function getExerciseHistory(
  exercise: { id?: string; name: string },
  deps: Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo"> & Partial<Pick<ProgressionDeps, "progressionRepo">>,
  // The session being logged right now. On the phone the draft lives in the same
  // table as finished sessions, so without this it reads as "last time".
  // includeExcluded: also sessions marked "Exclude from progression" (goals count a real
  // set wherever it was done).
  // beforeLogIt: also the best lift typed in at setup, as an entry at the time it was typed (isBeforeLogIt), so
  // records, the strength estimate and goals count it (round 30, call C). Needs deps.progressionRepo.
  opts: { excludeSessionId?: string; includeExcluded?: boolean; beforeLogIt?: boolean } = {},
): Promise<ExerciseHistoryResult> {
  const [sessions, exerciseData] = await Promise.all([
    deps.workoutRepo.listAllSessions(),
    exercise.id
      ? deps.exerciseRepo.getById(exercise.id)
      : deps.exerciseRepo.getByName(exercise.name),
  ]);

  const history = exerciseHistoryFrom(sessions, exercise, opts);
  if (opts.beforeLogIt && deps.progressionRepo) {
    const lift = (await getExerciseProgressionSettings(exercise, { progressionRepo: deps.progressionRepo, exerciseRepo: deps.exerciseRepo }).catch(() => null))?.startingLift;
    if (lift && lift.weightKg > 0 && lift.reps > 0) {
      history.push(startingLiftEntry({ ...lift, exerciseId: exercise.id, exerciseName: exercise.name }));
      history.sort((a, b) => a.performedAtMs - b.performedAtMs);
    }
  }
  return { history, exerciseData };
}
