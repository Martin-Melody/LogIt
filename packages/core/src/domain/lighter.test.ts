import { describe, expect, it } from "vitest";
import { blockLighter, lightenProgramDay, lightenSession, lighterKg, sessionEffort, todaysEffort } from "./lighter";
import type { SetEntry, WorkoutSession } from "./workout";

const planned = (id: string, weight: number, extra: Partial<SetEntry> = {}): SetEntry =>
  ({ id, setType: "normal", reps: 0, weight, orderIndex: 0, target: { reps: 8, weight }, ...extra });
const session = (sets: SetEntry[]): WorkoutSession => ({
  id: "s", startedAtMs: 0,
  blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "High Row", orderIndex: 0, sets } }],
});
const sets = (s: WorkoutSession) => (s.blocks[0]!.data as { sets: SetEntry[] }).sets;

describe("lighter", () => {
  it("rounds down to 2.5 kg or 5 lb", () => {
    expect(lighterKg(85, 90, "kg")).toBe(75);
    expect(lighterKg(60, 70, "kg")).toBe(40);
    expect(lighterKg(20, 70, "kg")).toBe(12.5); // dips: the added weight
    expect(lighterKg(70.31, 90, "lbs")).toBeCloseTo(61.23, 1); // 155 lb → 135 lb
  });

  it("lightens sets not done yet, remembers the plan, and goes back at 100%", () => {
    const done = planned("a", 85, { completed: true, reps: 10 });
    const typed = planned("c", 85, { weight: 80 });
    const s = lightenSession(session([done, planned("b", 85), typed, planned("bw", 0)]), () => ({ pct: 90 }), "kg");
    expect(sets(s).map((x) => x.weight)).toEqual([85, 75, 80, 0]);
    expect(sets(s)[1]).toMatchObject({ lighter: { pct: 90, fromKg: 85 }, target: { weight: 75 } });
    expect(todaysEffort(s)).toBe(90);

    const s80 = lightenSession(s, () => ({ pct: 80 }), "kg");
    expect(sets(s80)[1]!.weight).toBe(67.5); // from the plan, not from 75

    const back = lightenSession(s80, () => null, "kg");
    expect(sets(back)[1]).toMatchObject({ weight: 85, target: { weight: 85 } });
    expect(sets(back)[1]!.lighter).toBeUndefined();
    expect(todaysEffort(back)).toBe(100);
  });

  it("a block's share is not today's effort", () => {
    const s = lightenSession(session([planned("b", 100)]), () => ({ pct: 70, tagId: "t1" }), "kg");
    expect(sets(s)[0]).toMatchObject({ weight: 70, lighter: { pct: 70, tagId: "t1" } });
    expect(todaysEffort(s)).toBe(100);
  });

  it("undefined leaves a block as it is", () => {
    const s = lightenSession(session([planned("b", 100)]), () => ({ pct: 70, tagId: "t1" }), "kg");
    expect(lightenSession(s, () => undefined, "kg")).toBe(s);
  });

  it("nothing to change keeps the same session", () => {
    const s = session([planned("b", 100)]);
    expect(lightenSession(s, () => null, "kg")).toBe(s);
  });

  it("says how a done workout was lighter, and from where", () => {
    const done = (id: string, extra: Partial<SetEntry> = {}): SetEntry => ({ id, setType: "normal", reps: 8, weight: 60, orderIndex: 0, completed: true, ...extra });
    const s: WorkoutSession = { id: "s", startedAtMs: 0, blocks: [
      { id: "row", type: "strength", orderIndex: 0, data: { exerciseName: "T-Bar Row", orderIndex: 0, sets: [done("a")] } },
      { id: "pull", type: "strength", orderIndex: 1, data: { exerciseName: "Lat Pulldown", orderIndex: 1, sets: [done("b", { weight: 62.5, lighter: { pct: 90, fromKg: 70 } })] } },
    ] };
    expect(sessionEffort(s)).toEqual({ pct: 90, fromBlockId: "pull", fromStart: false });
    expect(blockLighter(s.blocks[1]!.data as never)).toEqual({ pct: 90, fromKg: 70 });
    expect(blockLighter(s.blocks[0]!.data as never)).toBeNull();
  });
});

describe("lightenProgramDay", () => {
  it("puts a coach's program day's working sets at the block's share, filled-in numbers and all", () => {
    const day = session([
      { id: "w", setType: "warmup", reps: 5, weight: 30, orderIndex: 0 },
      { id: "a", setType: "normal", reps: 8, weight: 60, orderIndex: 1 },
      { id: "b", setType: "normal", reps: 8, weight: 60, orderIndex: 2 },
    ]);
    const out = sets(lightenProgramDay(day, () => ({ pct: 70, tagId: "t" }), "kg"));
    expect(out.map((s) => s.weight)).toEqual([30, 40, 40]); // 42, rounded down to 2.5
    expect(out[1]!.lighter).toEqual({ pct: 70, fromKg: 60, tagId: "t" });
    expect(lightenProgramDay(day, () => null, "kg")).toBe(day);
  });
});
