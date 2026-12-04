import type { TrainingBlockTagRepo } from "@logit/core/data/trainingBlockTagRepo";
import { ALL_LIFTS_KEY, type TrainingBlockTag } from "@logit/core/domain/trainingBlockTag";
import { getDb } from "$lib/data/db/sqlite";
import { getActiveOwnerId } from "$lib/data/activeOwner";

function owner(): string {
  return getActiveOwnerId() ?? "default";
}

function parse(values: unknown[] | undefined): TrainingBlockTag[] {
  return ((values ?? []) as { data: string }[]).flatMap((row) => {
    try { return [JSON.parse(row.data) as TrainingBlockTag]; } catch { return []; }
  });
}

export function createSqliteTrainingBlockTagRepo(): TrainingBlockTagRepo {
  return {
    async listForExercise(key: string): Promise<TrainingBlockTag[]> {
      const db = getDb();
      const res = await db.query(
        `SELECT data FROM training_block_tags WHERE owner_id = ? AND exercise_key IN (?, ?) ORDER BY created_at_ms ASC`,
        [owner(), key, ALL_LIFTS_KEY],
      );
      return parse(res.values);
    },

    async listAll(): Promise<TrainingBlockTag[]> {
      const res = await getDb().query(`SELECT data FROM training_block_tags WHERE owner_id = ? ORDER BY created_at_ms ASC`, [owner()]);
      return parse(res.values);
    },

    async create(tag: TrainingBlockTag): Promise<void> {
      const db = getDb();
      const key = tag.allLifts ? ALL_LIFTS_KEY : tag.exerciseId ?? tag.exerciseName.toLowerCase().trim();
      await db.run(
        `INSERT OR REPLACE INTO training_block_tags(owner_id, id, exercise_key, data, created_at_ms) VALUES(?, ?, ?, ?, ?)`,
        [owner(), tag.id, key, JSON.stringify(tag), tag.createdAtMs],
      );
    },

    async update(tag: TrainingBlockTag): Promise<void> {
      const db = getDb();
      await db.run(
        `UPDATE training_block_tags SET data = ? WHERE owner_id = ? AND id = ?`,
        [JSON.stringify(tag), owner(), tag.id],
      );
    },

    async delete(id: string): Promise<void> {
      const db = getDb();
      await db.run(`DELETE FROM training_block_tags WHERE owner_id = ? AND id = ?`, [owner(), id]);
    },
  };
}
