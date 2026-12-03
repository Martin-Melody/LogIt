import type { StrengthBlockData, WorkoutSession } from "./workout";

/** In a row, the same swap made "just today" before the swap sheet suggests putting it in the plan. */
export const USUAL_SWAP_TIMES = 3;

/**
 * The exercise done instead of `from` the last USUAL_SWAP_TIMES times this split planned it, on any of its
 * days (Martin's PPL has two Back & Biceps days), when it was the same one every time; else null.
 * `sessions` newest first. A swap keeps the planned block's id, so the plan line and the block are
 * matched by it.
 */
export function usualSwap(
  sessions: WorkoutSession[],
  splitId: string,
  from: { name: string; exerciseId?: string },
): { name: string; exerciseId?: string } | null {
  const same = (a: { name: string; exerciseId?: string }, b: { name: string; exerciseId?: string }) =>
    a.exerciseId && b.exerciseId ? a.exerciseId === b.exerciseId : a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
  const planned = (s: WorkoutSession) => s.source?.plan?.find((p) => p.type === "strength" && same({ name: p.name, exerciseId: p.exerciseId }, from));
  const times = sessions.filter((s) => s.endedAtMs && s.source?.kind === "split" && s.source.parentId === splitId && planned(s)).slice(0, USUAL_SWAP_TIMES);
  if (times.length < USUAL_SWAP_TIMES) return null;
  let to: { name: string; exerciseId?: string } | null = null;
  for (const s of times) {
    const line = planned(s)!;
    const block = s.blocks.find((b) => b.id === line.blockId && b.type === "strength");
    if (!block) return null;
    const d = block.data as StrengthBlockData;
    const done = { name: d.exerciseName, exerciseId: d.exerciseId };
    if (same(done, from) || (to && !same(done, to))) return null;
    to = done;
  }
  return to;
}
