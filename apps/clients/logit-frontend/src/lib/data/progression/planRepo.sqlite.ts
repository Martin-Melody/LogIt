import type { OwnPlan, PlanRepo } from "@logit/core/data/planRepo";
import { getDb } from "$lib/data/db/sqlite";
import { getActiveOwnerId } from "$lib/data/activeOwner";

const owner = () => getActiveOwnerId() ?? "default";

export function createSqlitePlanRepo(): PlanRepo {
  return {
    async listAll() {
      const res = await getDb().query(`SELECT data FROM plans WHERE owner_id = ? ORDER BY created_at_ms ASC`, [owner()]);
      return ((res.values ?? []) as { data: string }[]).flatMap((r) => { try { return [JSON.parse(r.data) as OwnPlan]; } catch { return []; } });
    },
    async save(plan) {
      await getDb().run(`INSERT OR REPLACE INTO plans(owner_id, id, data, created_at_ms) VALUES(?, ?, ?, ?)`, [owner(), plan.id, JSON.stringify(plan), plan.createdAtMs]);
    },
    async remove(id) {
      await getDb().run(`DELETE FROM plans WHERE owner_id = ? AND id = ?`, [owner(), id]);
    },
  };
}
