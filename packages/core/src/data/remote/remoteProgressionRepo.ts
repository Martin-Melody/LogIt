import type { ProgressionRepo } from "../progressionRepo";
import type { ExerciseProgressionSettings } from "../../domain/progression";
import { syncApi } from "../../api/syncApi";

const NOT_SUPPORTED = "Not supported in read-only remote mode.";

/** Read-only ProgressionRepo stub for the web app. Per-device progression-algorithm
 * state (active algorithm, per-exercise plateau state, analytics plugin choice) was
 * never designed to sync — it's out of scope for a read-only cloud analytics view.
 * All reads come back empty so usecases that optionally enrich with this data (e.g.
 * getProgressData's algorithmState) degrade gracefully instead of crashing. See
 * remoteWorkoutRepo.ts for the pattern this follows.
 * Exercise settings do sync: your own are read (best lifts typed in at setup count for records and goals, round
 * 30 call C). A client's (clientId) aren't shared with a coach, so those come back empty. */
export function createRemoteProgressionRepo(clientId?: string): ProgressionRepo {
  let settings: Promise<ExerciseProgressionSettings[]> | null = null;
  const listSettings = () =>
    (settings ??= clientId
      ? Promise.resolve([])
      : syncApi.pullExerciseSettings(0).then(({ settings: rows }) =>
          rows.flatMap((r) => {
            if (r.deletedAtMs || !r.dataJson) return [];
            try {
              return [JSON.parse(r.dataJson) as ExerciseProgressionSettings];
            } catch {
              return [];
            }
          }),
        ));
  return {
    async getExerciseSettings(key) {
      return (await listSettings()).find((r) => r.key === key) ?? null;
    },
    listExerciseSettings: listSettings,

    async getConfig() {
      return null;
    },
    async saveConfig() {
      throw new Error(NOT_SUPPORTED);
    },
    async clearConfig() {
      throw new Error(NOT_SUPPORTED);
    },

    async getMobilityConfig() {
      return null;
    },
    async saveMobilityConfig() {
      throw new Error(NOT_SUPPORTED);
    },
    async clearMobilityConfig() {
      throw new Error(NOT_SUPPORTED);
    },

    async getMuscleGroupInsightConfig() {
      return null;
    },
    async saveMuscleGroupInsightConfig() {
      throw new Error(NOT_SUPPORTED);
    },
    async clearMuscleGroupInsightConfig() {
      throw new Error(NOT_SUPPORTED);
    },

    async getAnalyticsConfig() {
      return null;
    },
    async saveAnalyticsConfig() {
      throw new Error(NOT_SUPPORTED);
    },
    async clearAnalyticsConfig() {
      throw new Error(NOT_SUPPORTED);
    },

    async getExerciseState() {
      return null;
    },
    async saveExerciseState() {
      throw new Error(NOT_SUPPORTED);
    },
    async listExerciseStates() {
      return [];
    },
    async clearStates() {
      throw new Error(NOT_SUPPORTED);
    },
    async resetExerciseState() {
      throw new Error(NOT_SUPPORTED);
    },

    async getAlgorithmPreferences() {
      return null;
    },
    async setAlgorithmPreferences() {
      throw new Error(NOT_SUPPORTED);
    },
  };
}
