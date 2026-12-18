import { getWorkoutRepo } from "$lib/data/repoProvider";
import type { CardioBlockData, MobilityBlockData, StrengthBlockData, WorkoutSession } from "@logit/core/domain/workout";

/** A workout with nothing logged, left open this long, closes itself: Orla found one "in progress" for
 * 71 hours and had to discard it before she could start (round 30, call L). Nothing is lost. */
export const STALE_EMPTY_MS = 12 * 60 * 60 * 1000;

export function nothingLogged(s: WorkoutSession): boolean {
  return s.blocks.every((b) => {
    if (b.type === "strength") return !(b.data as StrengthBlockData).sets.some((x) => x.completed);
    if (b.type === "mobility") return !(b.data as MobilityBlockData).sets.some((x) => x.completed);
    if (b.type === "cardio") return !(b.data as CardioBlockData).intervals.some((x) => (x.durationMs ?? 0) > 0 || (x.distanceM ?? 0) > 0);
    return true;
  });
}

export async function loadDraftSession(nowMs = Date.now()): Promise<WorkoutSession | null> {
  const repo = getWorkoutRepo();
  const draft = await repo.loadDraftSession();
  if (draft && !draft.note?.trim() && nowMs - draft.startedAtMs > STALE_EMPTY_MS && nothingLogged(draft)) {
    await repo.clearDraftSession();
    return null;
  }
  return draft;
}
