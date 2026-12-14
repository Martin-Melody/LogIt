// Fixes to built-ins in the bank reach phones that already have the row (applyBankFixes).
import { describe, expect, it } from "vitest";
import { createNodeSqliteDb } from "./support/nodeSqliteDb";
import { applyBankFixes, createSchemaAndSeed } from "$lib/data/db/sqlite";
import { CORE_EXERCISES } from "@logit/core/domain/coreExercises";

const one = async (db: ReturnType<typeof createNodeSqliteDb>, id: string) =>
  (await db.query(`SELECT exercise_type, primary_muscles FROM exercises WHERE id = ?`, [id])).values![0];

describe("applyBankFixes", () => {
  it("a fresh install gets the bank's types and muscles", async () => {
    const db = createNodeSqliteDb();
    await createSchemaAndSeed(db);
    expect((await one(db, "core_dips")).exercise_type).toBe("bodyweight");
    expect((await one(db, "core_pull_up")).exercise_type).toBe("bodyweight");
    expect((await one(db, "core_hip_adduction")).primary_muscles).toBe('["adductors"]');
    const ids = (await db.query(`SELECT id FROM exercises WHERE is_core = 1`, [])).values!.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(CORE_EXERCISES.map((e) => e.id)));
    expect((await one(db, "core_assisted_dip")).exercise_type).toBe("assisted");
  });

  it("fixes rows still on the old value, keeps your own edits", async () => {
    const db = createNodeSqliteDb();
    await createSchemaAndSeed(db);
    // An install from before the fix, where you'd set Plank to assisted yourself.
    await db.run(`UPDATE exercises SET exercise_type = 'normal' WHERE id IN ('core_dips', 'core_plank')`, []);
    await db.run(`UPDATE exercises SET exercise_type = 'assisted' WHERE id = 'core_plank'`, []);
    await db.run(`UPDATE exercises SET primary_muscles = '["glutes"]' WHERE id = 'core_hip_adduction'`, []);
    await db.run(`DELETE FROM meta WHERE key = 'library_bank_fixes_2026_12'`, []);
    // Each call is a trip to the phone's database; one per lift timed out the first start (1.0.18 on the emulator).
    let calls = 0;
    const run = db.run.bind(db);
    db.run = (...args: Parameters<typeof db.run>) => (calls++, run(...args));
    await applyBankFixes(db);
    expect(calls).toBeLessThanOrEqual(5);
    expect((await one(db, "core_dips")).exercise_type).toBe("bodyweight");
    expect((await one(db, "core_plank")).exercise_type).toBe("assisted");
    expect((await one(db, "core_hip_adduction")).primary_muscles).toBe('["adductors"]');
  });
});
