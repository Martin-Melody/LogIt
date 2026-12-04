// Lighter blocks (mock-up "How hard was that?", boards 5–6): training block tags with a %, for a while, on
// some lifts or all. Kept in the block tag repo; this store holds them for plans and Home.
// They sync (syncService pushTrainingBlocks); a coach's blocks ("setBy") come from the server and only that
// coach changes them (board 7).
import { writable } from "svelte/store";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { createId } from "@logit/core/domain/ids";
import { nowMs } from "@logit/core/domain/time";
import { createTrainingBlockTag } from "@logit/core/usecases/progression/createTrainingBlockTag";
import { deleteTrainingBlockTag } from "@logit/core/usecases/progression/deleteTrainingBlockTag";
import { combineLighter, lighterBlockFor, type TrainingBlockTag } from "@logit/core/domain/trainingBlockTag";
import type { LighterPick } from "@logit/core/domain/lighter";
import type { StrengthBlockData } from "@logit/core/domain/workout";
import { pushTrainingBlocks } from "$lib/sync/syncService";

export const lighterTags = writable<TrainingBlockTag[]>([]);
let loaded: Promise<TrainingBlockTag[]> | null = null;

export function loadLighterTags(force = false): Promise<TrainingBlockTag[]> {
  if (!loaded || force) {
    loaded = (getProgressionDeps().trainingBlockTagRepo.listAll?.() ?? Promise.resolve([]))
      .then((all) => { const tags = all.filter((t) => t.loadPct); lighterTags.set(tags); return tags; })
      .catch(() => []);
  }
  return loaded;
}

/** What a strength block plans at: Today's effort or a lighter block on it, whichever is lighter. */
export function lighterPick(tags: TrainingBlockTag[], atMs: number, todayPct: number) {
  return (d: StrengthBlockData): LighterPick | null =>
    combineLighter(todayPct, lighterBlockFor(tags, { id: d.exerciseId, name: d.exerciseName }, atMs));
}

export { groupLabel, lighterGroups, type LighterGroup, type LighterInput } from "@logit/core/domain/lighterGroups";
import type { LighterGroup, LighterInput } from "@logit/core/domain/lighterGroups";

/** Save a new block, or replace `group`'s tags with the new ones. */
export async function saveLighterGroup(input: LighterInput, group?: LighterGroup): Promise<void> {
  const deps = getProgressionDeps();
  if (group) for (const t of group.tags) await deleteTrainingBlockTag(t.id, deps);
  const groupId = group?.id.startsWith("tbg") ? group.id : createId("tbg");
  const targets = input.allLifts ? [{ name: "All lifts" }] : input.lifts;
  for (const ex of targets) {
    await createTrainingBlockTag({
      exerciseId: ex.id, exerciseName: ex.name, startMs: input.startMs, endMs: input.endMs,
      reason: input.reason, note: input.note, loadPct: input.loadPct, rampToFull: input.rampToFull,
      allLifts: input.allLifts, groupId,
    }, deps);
  }
  await loadLighterTags(true);
  void pushTrainingBlocks(group?.tags.map((t) => t.id) ?? []);
}

/** "I'm back": the block ends now. */
export async function endLighterGroup(group: LighterGroup): Promise<void> {
  const repo = getProgressionDeps().trainingBlockTagRepo;
  const now = nowMs();
  for (const t of group.tags) await repo.update({ ...t, endMs: Math.max(t.startMs + 1, now), updatedAtMs: now });
  await loadLighterTags(true);
  void pushTrainingBlocks();
}

export async function deleteLighterGroup(group: LighterGroup): Promise<void> {
  for (const t of group.tags) await deleteTrainingBlockTag(t.id, getProgressionDeps());
  await loadLighterTags(true);
  void pushTrainingBlocks(group.tags.map((t) => t.id));
}
