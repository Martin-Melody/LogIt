import { describe, expect, it } from "vitest";
import { blockGrid, gridCellText } from "./blockGrid";
import { newMesocycle, setBlockCell } from "./mesocycle";
import type { WorkoutSplit } from "./WorkoutSplit";
import type { WorkoutSession } from "./workout";

const DAY = 86_400_000;
const MON = new Date("2026-11-30T00:00:00").getTime();
const split = { id: "s", name: "UL", schedule: "weekdays", days: [
  { id: "d1", orderIndex: 0, weekday: 1, blocks: [{ id: "b1", type: "strength", orderIndex: 0, exerciseName: "Bench Press", targets: { sets: 3, reps: 8 } }] },
] } as unknown as WorkoutSplit;
const done = (at: number, weight: number): WorkoutSession => ({ id: `w${at}`, startedAtMs: at, endedAtMs: at + 3600_000, source: { kind: "split", parentId: "s", parentName: "UL", dayId: "d1", dayName: "Upper" },
  blocks: [{ id: "x", type: "strength", orderIndex: 0, data: { exerciseName: "Bench Press", sets: [{ id: "s1", orderIndex: 0, reps: 8, weight, completed: true, setType: "normal" }] } }] } as unknown as WorkoutSession);

describe("the block's grid (B14)", () => {
  it("shows done weeks, plans the rest with the week's type, and keeps typed cells", () => {
    const b = setBlockCell(newMesocycle({ plan: { kind: "split", splitId: "s" }, startAtMs: MON, nowMs: MON }), 4, [{ dayId: "d1", blockId: "b1" }], { sets: 4, reps: 6, weight: 82.5 }, MON);
    const rows = blockGrid(b, split, [done(MON, 77.5), done(MON + 7 * DAY, 80)], MON + 15 * DAY);
    const c = rows[0]!.cells;
    expect(c.map((x) => x.source)).toEqual(["done", "done", "planned", "typed", "planned"]);
    expect(gridCellText(c[1]!)).toBe("1 × 8 · 80");
    expect(gridCellText(c[3]!)).toBe("4 × 6 · 82.5");
    expect(c[4]!.sets).toBe(2);
    expect(c[2]!.weight).toBeGreaterThan(70);
  });
});
