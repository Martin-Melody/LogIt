import { exerciseHistoryFrom } from "../../domain/exerciseHistory";
import type { ExerciseHistoryEntry } from "../../domain/progression";
import type { Exercise } from "../../domain/exercise";
import type { ProgressionDeps } from "./deps";

export type ExerciseHistoryResult = {
  history: ExerciseHistoryEntry[]; // oldest first
  exerciseData: Exercise | null;
};

export async function getExerciseHistory(
  exercise: { id?: string; name: string },
  deps: Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo">,
  // The session being logged right now. On the phone the draft lives in the same
  // table as finished sessions, so without this it reads as "last time".
  // includeExcluded: also sessions marked "Exclude from progression" (goals count a real
  // set wherever it was done).
  opts: { excludeSessionId?: string; includeExcluded?: boolean } = {},
): Promise<ExerciseHistoryResult> {
  const [sessions, exerciseData] = await Promise.all([
    deps.workoutRepo.listAllSessions(),
    exercise.id
      ? deps.exerciseRepo.getById(exercise.id)
      : deps.exerciseRepo.getByName(exercise.name),
  ]);

  return { history: exerciseHistoryFrom(sessions, exercise, opts), exerciseData };
}
