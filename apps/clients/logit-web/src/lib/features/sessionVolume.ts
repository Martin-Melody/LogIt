import { bodyweightKgNow, makeBodyweightLookup } from "@logit/core/domain/bodyweight";
import type { AssistedOf } from "@logit/core/domain/sessionHistory";
import { getSessionVolumeKg, type WorkoutSession } from "@logit/core/domain/workout";
import { syncApi } from "@logit/core/api/syncApi";
import { getOwnNutritionDeps, getWebDeps, getWebNutritionDeps } from "$lib/deps";

/** Session volume (kg) as the phone counts it: bodyweight work at the weigh-in of that day (the profile weight with none)
 * ± the logged number, assisted lifts as bodyweight minus the help. `clientId` for a coach reading a client. */
export async function loadSessionVolume(clientId?: string): Promise<((s: WorkoutSession) => number) & { assistedOf: AssistedOf }> {
  const nutrition = clientId ? getWebNutritionDeps(clientId) : getOwnNutritionDeps();
  const [entries, profile, exercises] = await Promise.all([
    nutrition.nutritionRepo.listWeightEntries().catch(() => []),
    syncApi.pullProfile(clientId).then((r) => r.profile).catch(() => null),
    getWebDeps(clientId).exerciseRepo.list({ limit: 10_000 }).catch(() => []),
  ]);
  const bodyweightAt = makeBodyweightLookup(entries, bodyweightKgNow([], profile));
  const typeById = new Map(exercises.map((e) => [e.id, e.exerciseType]));
  const volumeKg = (s: WorkoutSession) =>
    getSessionVolumeKg(s, {
      bodyweightKg: bodyweightAt(s.endedAtMs ?? s.startedAtMs),
      exerciseTypeOf: (ex) => (ex.exerciseId ? typeById.get(ex.exerciseId) : undefined),
    });
  // The same lookup says which lifts are assisted, so records don't count more help as better.
  return Object.assign(volumeKg, { assistedOf: (id: string | undefined) => !!id && typeById.get(id) === "assisted" });
}
