// The lifter's own blocks on the web (training blocks plan, B14, B39, B49, B61): read from and sent to the
// server as sync rows, like the phone. A coach reads a client's with `clientId` (B19), never writes them.
import { syncApi } from "@logit/core/api/syncApi";
import type { Mesocycle } from "@logit/core/domain/mesocycle";

export async function loadBlocks(clientId?: string): Promise<Mesocycle[]> {
  const { blocks } = await syncApi.pullBlocks(0, clientId);
  return blocks.flatMap((r) => {
    if (r.deletedAtMs || !r.dataJson) return [];
    try { return [JSON.parse(r.dataJson) as Mesocycle]; } catch { return []; }
  });
}

export async function saveBlock(b: Mesocycle): Promise<Mesocycle> {
  const next = { ...b, updatedAtMs: Math.max(Date.now(), b.updatedAtMs + 1) };
  await syncApi.pushBlocks([{ id: next.id, createdAtMs: next.createdAtMs, updatedAtMs: next.updatedAtMs, dataJson: next.deletedAtMs ? null : JSON.stringify(next), deletedAtMs: next.deletedAtMs ?? null }] as Parameters<typeof syncApi.pushBlocks>[0]);
  return next;
}
