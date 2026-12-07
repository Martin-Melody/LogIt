import type { MesocycleRepo } from "@logit/core/data/mesocycleRepo";
import type { Mesocycle } from "@logit/core/domain/mesocycle";
import { getDb } from "$lib/data/db/sqlite";
import { getActiveOwnerId } from "$lib/data/activeOwner";

const owner = () => getActiveOwnerId() ?? "default";

export function createSqliteMesocycleRepo(): MesocycleRepo {
  return {
    async listAll() {
      const res = await getDb().query(`SELECT data FROM mesocycles WHERE owner_id = ? ORDER BY created_at_ms ASC`, [owner()]);
      return ((res.values ?? []) as { data: string }[]).flatMap((r) => { try { return [JSON.parse(r.data) as Mesocycle]; } catch { return []; } });
    },
    async save(block) {
      await getDb().run(`INSERT OR REPLACE INTO mesocycles(owner_id, id, data, created_at_ms) VALUES(?, ?, ?, ?)`, [owner(), block.id, JSON.stringify(block), block.createdAtMs]);
    },
    async remove(id) {
      await getDb().run(`DELETE FROM mesocycles WHERE owner_id = ? AND id = ?`, [owner(), id]);
    },
  };
}
