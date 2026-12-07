// The lifter's own plans on the web (docs/plan-editor.md): read from and sent to the server as sync rows, like
// the phone. A coach reads a client's with `clientId`.
import { syncApi } from "@logit/core/api/syncApi";
import type { OwnPlan } from "@logit/core/data/planRepo";

export async function loadPlans(clientId?: string): Promise<OwnPlan[]> {
  const { plans } = await syncApi.pullPlans(0, clientId);
  return plans.flatMap((r) => {
    if (r.deletedAtMs || !r.dataJson) return [];
    try { return [JSON.parse(r.dataJson) as OwnPlan]; } catch { return []; }
  });
}

export async function savePlan(p: OwnPlan): Promise<OwnPlan> {
  const next = { ...p, updatedAtMs: Math.max(Date.now(), p.updatedAtMs + 1) };
  await syncApi.pushPlans([{ id: next.id, createdAtMs: next.createdAtMs, updatedAtMs: next.updatedAtMs, dataJson: next.deletedAtMs ? null : JSON.stringify(next), deletedAtMs: next.deletedAtMs ?? null }] as Parameters<typeof syncApi.pushPlans>[0]);
  return next;
}
