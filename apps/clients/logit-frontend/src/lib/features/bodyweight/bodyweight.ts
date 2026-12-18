import { get } from "svelte/store";
import { getAccountItem, setAccountItem } from "$lib/data/accountStorage";
import { profile } from "$lib/stores/profile.store";
import { getExerciseRepo, getNutritionRepo } from "$lib/data/repoProvider";
import { pushNutritionGoal, pushWeightEntry } from "$lib/sync/syncService";
import { createWeightEntry, localDateIso, type NutritionGoal, type WeightEntry } from "@logit/core/domain/nutrition";
import { withGoalWeight } from "@logit/core/nutrition/goalWeight";
import { smoothWeightSeries } from "@logit/core/nutrition/trend";
import { getLoadMode, makeBodyweightLookup, type BodyweightLookup } from "@logit/core/domain/bodyweight";
import type { ExerciseType } from "@logit/core/domain/exercise";
import { getSessionVolumeKg, type WorkoutSession } from "@logit/core/domain/workout";
import { displayToKg, kgToDisplay, latestWeight, type WeightUnit } from "$lib/features/nutrition/nutrition";

/**
 * The lifter's bodyweight for bodyweight-exercise volume (pull-ups at BW, dips at
 * BW−25 …). Comes from the weight log, so an old session uses what you weighed
 * then; the profile weight stands in when nothing has been logged.
 */

/** Profile weight in kg, or null. It's stored in the profile's display unit. */
export function profileBodyweightKg(): number | null {
  const p = get(profile);
  if (p.weight == null || !(p.weight > 0)) return null;
  return displayToKg(p.weight, (p.weightUnit ?? "kg") as WeightUnit);
}

// The Progress page asks once per exercise; one read of the log serves them all.
let cached: { at: number; promise: Promise<BodyweightLookup> } | null = null;
const CACHE_MS = 10_000;

export function loadBodyweightLookup(): Promise<BodyweightLookup> {
  const now = Date.now();
  if (cached && now - cached.at < CACHE_MS) return cached.promise;
  const promise = getNutritionRepo()
    .listWeightEntries()
    .catch(() => [])
    .then((entries) => makeBodyweightLookup(entries, profileBodyweightKg()));
  cached = { at: now, promise };
  return promise;
}

export async function hasBodyweight(): Promise<boolean> {
  return (await loadBodyweightLookup())(Date.now()) != null;
}

/** Log a weigh-in for a day (today unless given). A day that already has one gets it replaced;
 * `replaced` is what was there, so the caller can offer Undo. */
export async function saveBodyweight(
  value: number,
  unit: WeightUnit,
  dateIso = localDateIso(),
): Promise<{ entry: WeightEntry; replaced: WeightEntry | null }> {
  const kg = displayToKg(value, unit);
  const replaced = (await getNutritionRepo().listWeightEntries()).find((e) => e.dateIso === dateIso && !e.deletedAtMs) ?? null;
  const entry = replaced ? { ...replaced, weightKg: kg, updatedAtMs: Date.now() } : createWeightEntry(dateIso, kg);
  await putWeightEntry(entry);
  return { entry, replaced };
}

/** Save a weigh-in exactly as given (an edit, an Undo). Sync, the profile weight and the
 * bodyweight lookup all follow, so every way of changing the log goes through here or removeWeightEntry. */
export async function putWeightEntry(entry: WeightEntry): Promise<void> {
  await getNutritionRepo().saveWeightEntry(entry);
  pushWeightEntry(entry);
  await afterWeightChange();
}

export async function removeWeightEntry(entry: WeightEntry): Promise<void> {
  await getNutritionRepo().deleteWeightEntry(entry.id);
  const now = Date.now();
  pushWeightEntry({ ...entry, deletedAtMs: now, updatedAtMs: now });
  await afterWeightChange();
}

/** The profile weight follows the newest weigh-in, so screens without the log show something sane. */
async function afterWeightChange(): Promise<void> {
  cached = null;
  const latest = latestWeight(await getNutritionRepo().listWeightEntries());
  if (latest) {
    const profileUnit = (get(profile).weightUnit ?? "kg") as WeightUnit;
    profile.save({ weight: Math.round(kgToDisplay(latest.weightKg, profileUnit) * 100) / 100 });
  }
  void import("$lib/features/profileWidgets/publicProfileSync").then((m) => m.syncOwnProfile());
}

/** What a session's volume needs beyond its sets: bodyweight by date and exercise types. */
export type VolumeContext = {
  bodyweightAt: BodyweightLookup;
  typeById: Map<string, ExerciseType | undefined>;
};

export async function loadVolumeContext(): Promise<VolumeContext> {
  const [bodyweightAt, exercises] = await Promise.all([
    loadBodyweightLookup(),
    getExerciseRepo().list({ limit: 10_000 }).catch(() => []),
  ]);
  return { bodyweightAt, typeById: new Map(exercises.map((e) => [e.id, e.exerciseType])) };
}

/** Session volume (kg) with bodyweight work counted at bodyweight ± the logged number. */
export function sessionVolumeKg(session: WorkoutSession, ctx: VolumeContext | null): number {
  if (!ctx) return getSessionVolumeKg(session);
  return getSessionVolumeKg(session, {
    bodyweightKg: ctx.bodyweightAt(session.endedAtMs ?? session.startedAtMs),
    exerciseTypeOf: (ex) => (ex.exerciseId ? ctx.typeById.get(ex.exerciseId) : undefined),
  });
}

const DISMISSED_KEY = "logit:bodyweightPrompt:dismissedAt";
const DISMISS_FOR_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Ask for bodyweight when adding this exercise? Only for bodyweight / assisted
 * work, only while no bodyweight is known, and not again for a week after
 * "Not now".
 */
export async function shouldAskForBodyweight(name: string, exerciseType: ExerciseType | undefined): Promise<boolean> {
  if (getLoadMode(exerciseType, [], name) === "external") return false;
  try {
    const at = Number(getAccountItem(DISMISSED_KEY));
    if (at && Date.now() - at < DISMISS_FOR_MS) return false;
  } catch {}
  return !(await hasBodyweight());
}

export function dismissBodyweightPrompt(): void {
  try {
    setAccountItem(DISMISSED_KEY, String(Date.now()));
  } catch {}
}

/** Today's weight: the trend, else the last weigh-in, else the profile's. */
export function currentBodyweightKg(entries: WeightEntry[]): number | null {
  return smoothWeightSeries(entries).currentKg ?? latestWeight(entries)?.weightKg ?? profileBodyweightKg();
}

/** Sets the goal weight on the nutrition goal (null clears it), making one if there's none (round 30, call D). */
export async function saveGoalWeight(targetKg: number | null, opts: { currentKg: number | null; byIso?: string | null }): Promise<NutritionGoal> {
  const repo = getNutritionRepo();
  const next = withGoalWeight(await repo.getGoal().catch(() => null), targetKg, { ...opts, todayIso: localDateIso() });
  await repo.saveGoal(next);
  pushNutritionGoal(next);
  return next;
}
