// The lifter's own blocks (training blocks plan; canvas B1–B9, B46–B48, B58–B60), kept in the block repo and
// synced (syncService pushBlocks). This store holds them for Home, the split page and workouts.
import { writable, get } from "svelte/store";
import { getMesocycleRepo } from "$lib/data/repoProvider";
import { getSplit } from "$lib/usecases/Splits/getSplit";
import { listRecentSessions } from "$lib/usecases/listRecentSessions";
import { pushBlocks } from "$lib/sync/syncService";
import { blockToday, currentBlock, type BlockToday, type Mesocycle } from "@logit/core/domain/mesocycle";

export const blocks = writable<Mesocycle[]>([]);
/** The block on now and its week, for Home (refreshBlockNow). */
export const blockNow = writable<BlockToday | null>(null);
let loaded: Promise<Mesocycle[]> | null = null;

export function loadBlocks(force = false): Promise<Mesocycle[]> {
  if (!loaded || force) {
    loaded = getMesocycleRepo().listAll()
      .then((all) => { const live = all.filter((b) => !b.deletedAtMs); blocks.set(live); queueMicrotask(() => void refreshBlockNow()); return live; })
      .catch(() => []);
  }
  return loaded;
}

/** Save a block (new or changed) and send it. */
export async function saveBlock(b: Mesocycle): Promise<void> {
  await getMesocycleRepo().save({ ...b, updatedAtMs: Math.max(Date.now(), b.updatedAtMs) });
  await loadBlocks(true);
  void pushBlocks();
}

/** Delete one: a tombstone goes to the server, then it's gone here. */
export async function deleteBlock(b: Mesocycle): Promise<void> {
  const now = Date.now();
  await getMesocycleRepo().save({ ...b, deletedAtMs: now, updatedAtMs: now });
  await pushBlocks();
  await loadBlocks(true);
}

/** The block on now, with its week (split blocks count a rotation's passes), or null. */
export async function currentBlockToday(at = Date.now()): Promise<BlockToday | null> {
  const b = currentBlock(await loadBlocks(), at);
  if (!b) return null;
  const split = b.plan.kind === "split" ? await getSplit(b.plan.splitId).catch(() => null) : null;
  const sessions = split && (split.schedule ?? "rotation") === "rotation" ? await listRecentSessions(200).catch(() => []) : [];
  return blockToday(b, at, split, sessions);
}

/** The week a workout done now goes in (B2, B48): the running block on this split, or a block with no
 * split (it covers whatever is logged). Null outside a block's running weeks. */
export async function blockWeekFor(splitId: string | null, at = Date.now()): Promise<BlockToday | null> {
  const t = await currentBlockToday(at);
  if (!t || t.status !== "running") return null;
  const p = t.block.plan;
  return p.kind === "none" || (p.kind === "split" && p.splitId === splitId) ? t : null;
}

export async function refreshBlockNow(): Promise<BlockToday | null> {
  const t = await currentBlockToday().catch(() => null);
  blockNow.set(t);
  return t;
}

export function blocksNow(): Mesocycle[] {
  return get(blocks);
}
