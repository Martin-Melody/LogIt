// "This workout" changes made to a split day before it starts (the next-workout preview): kept as edits on
// top of the day, not a copy of it, so the split can still change underneath. Used the next time the day
// starts, then cleared.
import { createId } from "./ids";
import { normalizePlannedGroups, sortPlannedBlocks, type PlannedStrength, type SplitDay } from "./WorkoutSplit";

export type DayChange =
  | { kind: "swap"; blockId: string; exerciseName: string; exerciseId?: string }
  | { kind: "sets"; blockId: string; sets: number }
  | { kind: "remove"; blockId: string }
  | { kind: "add"; block: PlannedStrength }
  /** The whole order, by block id (ids not listed keep their place after these). */
  | { kind: "order"; ids: string[] }
  /** Today's effort: the workout's weights at this share of the plan (domain/lighter.ts). */
  | { kind: "effort"; pct: number };

/** Today's effort chosen in the preview, 100 when none. */
export function dayEffort(changes: DayChange[]): number {
  const c = changes.find((x) => x.kind === "effort");
  return c?.kind === "effort" ? c.pct : 100;
}

/** A new exercise for this workout only, at the end. */
export function addedBlock(exerciseName: string, exerciseId?: string): PlannedStrength {
  return { type: "strength", id: createId("pex"), orderIndex: 9_999, exerciseName, ...(exerciseId ? { exerciseId } : {}) };
}

/** The day as it'll start: its own blocks with the changes made on top. Changes to blocks no longer there are skipped. */
export function applyDayChanges(day: SplitDay, changes: DayChange[]): SplitDay {
  if (!changes.length) return day;
  let blocks = sortPlannedBlocks(day.blocks);
  for (const c of changes) {
    if (c.kind === "effort") continue;
    if (c.kind === "add") blocks = [...blocks, c.block];
    else if (c.kind === "remove") blocks = blocks.filter((b) => b.id !== c.blockId);
    else if (c.kind === "order") {
      const listed = c.ids.map((id) => blocks.find((b) => b.id === id)).filter((b) => !!b);
      blocks = [...listed, ...blocks.filter((b) => !c.ids.includes(b.id))];
    } else
      blocks = blocks.map((b) => {
        if (b.id !== c.blockId || b.type !== "strength") return b;
        return c.kind === "swap"
          ? { ...b, exerciseName: c.exerciseName, exerciseId: c.exerciseId }
          : { ...b, targets: { ...b.targets, sets: c.sets } };
      });
  }
  return normalizePlannedGroups({ ...day, blocks: blocks.map((b, i) => ({ ...b, orderIndex: i })) });
}

/** One more change: a second swap or set count on the same exercise replaces the first. */
export function withDayChange(changes: DayChange[], change: DayChange): DayChange[] {
  const same = (c: DayChange) =>
    c.kind === change.kind && (c.kind === "order" || c.kind === "effort" || ("blockId" in c && "blockId" in change && c.blockId === change.blockId));
  return [...changes.filter((c) => !same(c)), change];
}

/** Undo every change to one exercise (an added one goes away; a removed one comes back). */
export function withoutBlockChanges(changes: DayChange[], blockId: string): DayChange[] {
  return changes.filter((c) => (c.kind === "add" ? c.block.id !== blockId : c.kind === "order" || c.kind === "effort" ? true : c.blockId !== blockId));
}

/** What changed for one exercise, in words, or null: "Swapped from High Row", "3 sets (the plan has 1)", "Added". */
export function describeBlockChange(day: SplitDay, changes: DayChange[], blockId: string): string | null {
  if (changes.some((c) => c.kind === "add" && c.block.id === blockId)) return "Added for this workout";
  const original = day.blocks.find((b) => b.id === blockId);
  if (!original || original.type !== "strength") return null;
  const parts: string[] = [];
  const swap = changes.find((c) => c.kind === "swap" && c.blockId === blockId);
  if (swap) parts.push(`Instead of ${original.exerciseName}`);
  const sets = changes.find((c) => c.kind === "sets" && c.blockId === blockId);
  if (sets && sets.kind === "sets") parts.push(`${sets.sets} ${sets.sets === 1 ? "set" : "sets"}${original.targets?.sets ? ` (the plan has ${original.targets.sets})` : ""}`);
  return parts.length ? `${parts.join(", ")}, this workout only` : null;
}

/** Exercises taken out for this workout only, to show with an Undo. */
export function removedBlocks(day: SplitDay, changes: DayChange[]): { id: string; name: string }[] {
  return changes.flatMap((c) => {
    if (c.kind !== "remove") return [];
    const b = day.blocks.find((x) => x.id === c.blockId);
    return b?.type === "strength" ? [{ id: b.id, name: b.exerciseName }] : [];
  });
}
