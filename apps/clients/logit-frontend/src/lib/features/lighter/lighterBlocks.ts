// Lighter blocks (mock-up "How hard was that?", boards 5–6): training block tags with a %, for a while, on
// some lifts or all. Kept in the block tag repo; this store holds them for plans and Home.
// shortcut: tags are only on this phone (the repo isn't synced), so a coach can't set one and the web app
// doesn't see them; sync the repo before the coach side (boards 7 and 9).
import { writable } from "svelte/store";
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { createId } from "@logit/core/domain/ids";
import { nowMs } from "@logit/core/domain/time";
import { createTrainingBlockTag } from "@logit/core/usecases/progression/createTrainingBlockTag";
import { deleteTrainingBlockTag } from "@logit/core/usecases/progression/deleteTrainingBlockTag";
import { blockPctAt, combineLighter, lighterBlockFor, type TrainingBlockTag, type TrainingBlockTagReason } from "@logit/core/domain/trainingBlockTag";
import type { LighterPick } from "@logit/core/domain/lighter";
import type { StrengthBlockData } from "@logit/core/domain/workout";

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

/** Tags saved together, shown and changed as one. */
export type LighterGroup = {
  id: string;
  tags: TrainingBlockTag[];
  reason: TrainingBlockTagReason;
  note?: string;
  allLifts: boolean;
  lifts: { id?: string; name: string }[];
  loadPct: number;
  /** Its % today, or null when it isn't on. */
  pctNow: number | null;
  startMs: number;
  endMs?: number;
  rampToFull: boolean;
};

export function lighterGroups(tags: TrainingBlockTag[], atMs: number): LighterGroup[] {
  const by = new Map<string, TrainingBlockTag[]>();
  for (const t of tags) by.set(t.groupId ?? t.id, [...(by.get(t.groupId ?? t.id) ?? []), t]);
  return [...by.entries()].map(([id, ts]) => {
    const t = ts[0]!;
    return {
      id, tags: ts, reason: t.reason, note: t.note, allLifts: !!t.allLifts,
      lifts: ts.filter((x) => !x.allLifts).map((x) => ({ id: x.exerciseId, name: x.exerciseName })),
      loadPct: t.loadPct!, pctNow: blockPctAt(t, atMs), startMs: t.startMs, endMs: t.endMs, rampToFull: !!t.rampToFull,
    };
  });
}

/** "Left shoulder" or the reason. */
export function groupLabel(g: Pick<LighterGroup, "note" | "reason">): string {
  return g.note?.trim() || { injury: "Injury", "tempo-technique-change": "Changing technique", "deliberate-variation": "Deliberate variation", other: "Lighter block" }[g.reason];
}

export type LighterInput = {
  reason: TrainingBlockTagReason;
  note?: string;
  allLifts: boolean;
  lifts: { id?: string; name: string }[];
  loadPct: number;
  startMs: number;
  endMs?: number;
  rampToFull: boolean;
};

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
}

/** "I'm back": the block ends now. */
export async function endLighterGroup(group: LighterGroup): Promise<void> {
  const repo = getProgressionDeps().trainingBlockTagRepo;
  const now = nowMs();
  for (const t of group.tags) await repo.update({ ...t, endMs: Math.max(t.startMs + 1, now) });
  await loadLighterTags(true);
}

export async function deleteLighterGroup(group: LighterGroup): Promise<void> {
  for (const t of group.tags) await deleteTrainingBlockTag(t.id, getProgressionDeps());
  await loadLighterTags(true);
}
