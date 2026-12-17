import { createRemoteWorkoutRepo } from "@logit/core/data/remote/remoteWorkoutRepo";
import { startingLiftsFrom, type StartingLift } from "@logit/core/domain/startingLift";
import { createRemoteSplitRepo } from "@logit/core/data/remote/remoteSplitRepo";
import { createRemoteCoachProgramRepo } from "@logit/core/data/remote/remoteCoachProgramRepo";
import { createRemoteCheckinRepo, fetchClientCheckinSubmissions } from "@logit/core/data/remote/remoteCheckinRepo";
import { createRemoteExerciseRepo } from "@logit/core/data/remote/remoteExerciseRepo";
import type { ExerciseRepo } from "@logit/core/data/exercise/exerciseRepo";
import { canonicalExerciseId, coreExerciseById, findExerciseByName, CORE_EXERCISES } from "@logit/core/domain/coreExercises";
import { createRemoteProgressionRepo } from "@logit/core/data/remote/remoteProgressionRepo";
import { createRemoteNutritionRepo } from "@logit/core/data/remote/remoteNutritionRepo";
import { createSyncedNutritionRepo } from "@logit/core/data/remote/syncedNutritionRepo";
import { createRemoteCoachNutritionPlanRepo } from "@logit/core/data/remote/remoteCoachNutritionPlanRepo";
import {
  createRemoteCoachHabitRepo,
  fetchClientHabitEntries,
} from "@logit/core/data/remote/remoteCoachHabitRepo";
import { createOpenFoodFactsRepo } from "@logit/core/data/remote/openFoodFactsRepo";
import { syncApi, type RemoteProfile } from "@logit/core/api/syncApi";
import { createLocalAnalyticsRegistry } from "@logit/core/progression/localAnalyticsRegistry";
import { createLocalAlgorithmRegistry } from "@logit/core/progression/localAlgorithmRegistry";
import { createLocalMobilityAlgorithmRegistry } from "@logit/core/progression/localMobilityAlgorithmRegistry";
import { createLocalMuscleGroupInsightAlgorithmRegistry } from "@logit/core/progression/localMuscleGroupInsightAlgorithmRegistry";
import { createLocalNutritionAlgorithmRegistry } from "@logit/core/nutrition/algorithmRegistry";
import { createLocalNutritionAnalyticsRegistry } from "@logit/core/nutrition/analyticsRegistry";
import type { NutritionDeps } from "@logit/core/usecases/nutrition/deps";
import type { ProgressionDeps } from "@logit/core/usecases/progression/deps";
import type { TrainingBlockTagRepo } from "@logit/core/data/trainingBlockTagRepo";

// Training-block tags (§10.3.3) are created from the mobile app's exercise
// detail / session-edit surfaces — not a web dashboard concern yet. Stubbed
// read-only/no-op rather than wired to a real store.
const stubTrainingBlockTagRepo: TrainingBlockTagRepo = {
  async listForExercise() {
    return [];
  },
  async create() {},
  async update() {},
  async delete() {},
};

/** Repos/registries scoped to whichever account the token belongs to (default), or to a
 * specific client's data when `clientId` is given — a Studio-tier coach viewing a client
 * uses the exact same analytics usecases this way, no new analytics logic needed. Not
 * cached: these are cheap closures with no setup cost, and caching would risk serving a
 * previous client's repos after switching. */

/** The synced exercise repo only has the lifter's own exercises; fall back to the built-in
 * library so a core exercise's muscles are known too (as on the phone). Here for every web screen: the exercise page
 * said "Exercise not found." for Squat (round 30, Ciara). */
function withCoreExercises(repo: ExerciseRepo): ExerciseRepo {
  return new Proxy(repo, {
    get(t, key, receiver) {
      if (key === "getById") {
        return async (id: string) => (await t.getById(id)) ?? coreExerciseById(canonicalExerciseId(id)) ?? null;
      }
      if (key === "getByName") {
        return async (name: string) => (await t.getByName(name)) ?? findExerciseByName(CORE_EXERCISES, name) ?? null;
      }
      const v = Reflect.get(t, key, receiver);
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
}

export function getWebDeps(clientId?: string): ProgressionDeps {
  return {
    workoutRepo: createRemoteWorkoutRepo(clientId),
    progressionRepo: createRemoteProgressionRepo(clientId),
    exerciseRepo: withCoreExercises(createRemoteExerciseRepo(clientId)),
    algorithmRegistry: createLocalAlgorithmRegistry(),
    analyticsRegistry: createLocalAnalyticsRegistry(),
    mobilityAlgorithmRegistry: createLocalMobilityAlgorithmRegistry(),
    trainingBlockTagRepo: stubTrainingBlockTagRepo,
    muscleGroupInsightAlgorithmRegistry: createLocalMuscleGroupInsightAlgorithmRegistry(),
  };
}

/** Your best lifts typed in at setup (a client's aren't shared): records start from these (round 30, call C). */
export async function loadStartingLifts(clientId?: string): Promise<StartingLift[]> {
  return startingLiftsFrom((await getWebDeps(clientId).progressionRepo.listExerciseSettings?.().catch(() => [])) ?? []);
}

export function getWebSplitRepo(clientId?: string) {
  return createRemoteSplitRepo(clientId);
}

/** Coach-side authoring of training programs. Unscoped (always writes the caller's own
 * authored programs) — the read-only client-scoping the other repos do doesn't apply here. */
export function getWebCoachProgramRepo() {
  return createRemoteCoachProgramRepo();
}

/** Coach-side authoring of check-in schedules. */
export function getWebCheckinRepo() {
  return createRemoteCheckinRepo();
}

/** Coach-side authoring of a client's nutrition plan. */
export function getWebCoachNutritionPlanRepo() {
  return createRemoteCoachNutritionPlanRepo();
}

/** Coach-side authoring of a client's assigned habits. */
export function getWebCoachHabitRepo() {
  return createRemoteCoachHabitRepo();
}

/** Read-only nutrition usecase deps scoped to one client's data — for the coach's
 * monitoring view (diary / weight / adherence). */
export function getWebNutritionDeps(clientId: string): NutritionDeps {
  return {
    nutritionRepo: createRemoteNutritionRepo(clientId),
    foodDbRepo: createOpenFoodFactsRepo(),
    nutritionAlgorithmRegistry: createLocalNutritionAlgorithmRegistry(),
    nutritionAnalyticsRegistry: createLocalNutritionAnalyticsRegistry(),
  };
}

/** Open Food Facts search — for the coach building a meal plan (no bundled food DB on web). */
export function getWebFoodDbRepo() {
  return createOpenFoodFactsRepo();
}

/** Read+write nutrition deps for the logged-in user's OWN data — the personal
 * `/nutrition` screens on the web. Writes push straight to `/sync/nutrition/*`.
 * Not cached (cheap closures; a fresh repo per page load avoids stale caches). */
export function getOwnNutritionDeps(): NutritionDeps {
  return {
    nutritionRepo: createSyncedNutritionRepo(),
    foodDbRepo: createOpenFoodFactsRepo(),
    nutritionAlgorithmRegistry: createLocalNutritionAlgorithmRegistry(),
    nutritionAnalyticsRegistry: createLocalNutritionAnalyticsRegistry(),
  };
}

/** The logged-in user's own synced profile (height / weight / units) — used to seed the
 * nutrition goal form and pick a weight display unit. Cached for the session. */
let profileCache: Promise<RemoteProfile | null> | null = null;
export function getOwnProfile(): Promise<RemoteProfile | null> {
  profileCache ??= syncApi.pullProfile().then(({ profile }) => profile).catch(() => null);
  return profileCache;
}

/** After the dashboard changes the profile itself, so the next read is fresh. */
export function invalidateOwnProfile(): void {
  profileCache = null;
}

export { fetchClientCheckinSubmissions, fetchClientHabitEntries };
