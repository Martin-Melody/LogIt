// A block's review on the phone (B10, B42, B43, B56): what worked against the block before, and next block's
// sets from it, within the lifter's limits (Settings › Sets). Running it again can carry those sets.
import { getProgressionDeps } from "$lib/usecases/progressionDeps";
import { listRecentSessions } from "$lib/usecases/listRecentSessions";
import { getSplit } from "$lib/usecases/Splits/getSplit";
import { loadBlocks } from "./blocksStore";
import { getSetsSettings, isMainLift } from "./trainingPrefs";
import { listStartingLifts } from "$lib/features/onboarding/startingLifts";
import { loadVolumeContext } from "$lib/features/bodyweight/bodyweight";
import { blockRecords, nextBlockSets, placeSetChanges, whatWorked, type MusclesOf, type NextSetsRow, type WorkedRow } from "@logit/core/domain/blockReview";
import { runAgain, type Mesocycle } from "@logit/core/domain/mesocycle";
import type { MuscleGroup } from "@logit/core/domain/exercise";
import type { WorkoutSession } from "@logit/core/domain/workout";
import type { WorkoutSplit } from "@logit/core/domain/WorkoutSplit";

export async function loadMusclesOf(): Promise<MusclesOf> {
  const all = await getProgressionDeps().exerciseRepo.list().catch(() => []);
  const by = new Map(all.map((e) => [e.name.trim().toLowerCase(), (e.primaryMuscles ?? []) as MuscleGroup[]]));
  return (name) => by.get(name.trim().toLowerCase());
}

export type BlockReview = {
  block: Mesocycle;
  prev: Mesocycle | null;
  split: WorkoutSplit | null;
  sessions: WorkoutSession[];
  worked: WorkedRow[];
  next: NextSetsRow[];
  records: ReturnType<typeof blockRecords>;
  musclesOf: MusclesOf;
};

export async function loadReview(id: string): Promise<BlockReview | null> {
  const blocks = await loadBlocks();
  const block = blocks.find((b) => b.id === id);
  if (!block) return null;
  const [sessions, musclesOf, split, before, volumeCtx] = await Promise.all([
    listRecentSessions(800).catch(() => [] as WorkoutSession[]),
    loadMusclesOf(),
    block.plan.kind === "split" ? getSplit(block.plan.splitId).catch(() => null) : Promise.resolve(null),
    listStartingLifts(),
    loadVolumeContext().catch(() => null),
  ]);
  const earlier = blocks.filter((b) => b.id !== block.id && b.startedAtMs && block.startedAtMs && b.startedAtMs < block.startedAtMs).sort((a, b) => (b.startedAtMs ?? 0) - (a.startedAtMs ?? 0));
  const prev = earlier[0] ?? null;
  const worked = whatWorked(block, prev, sessions, musclesOf, earlier);
  const settings = getSetsSettings();
  const mainMuscles = new Set(worked.filter((r) => r.lift && isMainLift(r.lift)).map((r) => r.muscle));
  const next = nextBlockSets(worked, { maxChange: settings.maxChange, keep: (m) => settings.keepMainLifts && mainMuscles.has(m) });
  return { block, prev, split, sessions, worked, next, records: blockRecords(block, sessions, before, (id) => !!id && volumeCtx?.typeById.get(id) === "assisted"), musclesOf };
}

/** The next round, carrying next block's sets (B43 "Use these sets", or automatically: B56). */
export function nextRound(r: BlockReview, atMs: number, withSets: boolean): Mesocycle {
  const again = runAgain(r.block, atMs);
  const changed = r.next.filter((n) => n.to !== n.from);
  if (!withSets || !r.split || !changed.length) return { ...again, setChanges: undefined, setsNote: undefined };
  return {
    ...again,
    setChanges: placeSetChanges(r.split, changed.map((n) => ({ muscle: n.muscle, delta: n.to - n.from })), r.musclesOf),
    setsNote: { rows: changed.map((n) => ({ muscle: n.muscle, from: n.from, to: n.to, why: n.why })), blocks: r.prev ? 2 : 1 },
  };
}
