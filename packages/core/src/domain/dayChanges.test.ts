import { describe, expect, it } from "vitest";
import { addedBlock, applyDayChanges, describeBlockChange, removedBlocks, withDayChange, withoutBlockChanges, type DayChange } from "./dayChanges";
import { usualSwap } from "./usualSwap";
import type { SplitDay } from "./WorkoutSplit";
import type { WorkoutSession } from "./workout";

const day: SplitDay = {
  id: "d",
  orderIndex: 0,
  name: "Back & Biceps",
  blocks: [
    { type: "strength", id: "a", orderIndex: 0, exerciseName: "Incline Biceps Curl", exerciseId: "curl" },
    { type: "strength", id: "b", orderIndex: 1, exerciseName: "Pull Down", exerciseId: "pd", targets: { sets: 3 } },
    { type: "strength", id: "c", orderIndex: 2, exerciseName: "High Row", exerciseId: "hr" },
  ],
};
const names = (d: SplitDay) => d.blocks.map((b) => (b.type === "strength" ? b.exerciseName : ""));

describe("this workout's changes on a split day", () => {
  it("swaps, sets, removes, adds and reorders on top of the day", () => {
    const added = addedBlock("Face Pull", "fp");
    const changes: DayChange[] = [
      { kind: "swap", blockId: "c", exerciseName: "T-Bar Row", exerciseId: "tbar" },
      { kind: "sets", blockId: "b", sets: 4 },
      { kind: "remove", blockId: "a" },
      { kind: "add", block: added },
      { kind: "order", ids: ["c", "b"] },
    ];
    const out = applyDayChanges(day, changes);
    expect(names(out)).toEqual(["T-Bar Row", "Pull Down", "Face Pull"]);
    expect(out.blocks.map((b) => b.orderIndex)).toEqual([0, 1, 2]);
    expect(out.blocks[1]).toMatchObject({ targets: { sets: 4 } });
    expect(out.blocks[0]).toMatchObject({ id: "c", exerciseId: "tbar" });
  });

  it("leaves the day alone with no changes, and skips changes to exercises the split no longer has", () => {
    expect(applyDayChanges(day, [])).toBe(day);
    expect(names(applyDayChanges(day, [{ kind: "swap", blockId: "gone", exerciseName: "X" }]))).toEqual(names(day));
  });

  it("a second change of the same kind replaces the first; Undo takes all of one exercise's", () => {
    let c = withDayChange([], { kind: "sets", blockId: "b", sets: 4 });
    c = withDayChange(c, { kind: "sets", blockId: "b", sets: 2 });
    c = withDayChange(c, { kind: "swap", blockId: "b", exerciseName: "Lat Pulldown" });
    expect(c).toEqual([{ kind: "sets", blockId: "b", sets: 2 }, { kind: "swap", blockId: "b", exerciseName: "Lat Pulldown" }]);
    expect(describeBlockChange(day, c, "b")).toBe("Instead of Pull Down, 2 sets (the plan has 3), this workout only");
    expect(withoutBlockChanges(c, "b")).toEqual([]);
    const added = addedBlock("Face Pull");
    expect(withoutBlockChanges([{ kind: "add", block: added }], added.id)).toEqual([]);
  });

  it("lists exercises taken out, for their Undo", () => {
    expect(removedBlocks(day, [{ kind: "remove", blockId: "c" }])).toEqual([{ id: "c", name: "High Row" }]);
  });
});

describe("a swap made the same way three times in a row", () => {
  const session = (n: number, did: { name: string; id: string }, splitId = "p"): WorkoutSession =>
    ({
      id: `s${n}`,
      startedAtMs: n,
      endedAtMs: n + 1,
      source: { kind: "split", parentId: splitId, parentName: "PPL", dayId: `d${n % 2}`, dayName: "Back & Biceps", plan: [{ blockId: "c", type: "strength", name: "High Row", exerciseId: "hr", sets: [] }] },
      blocks: [{ id: "c", type: "strength", orderIndex: 0, data: { exerciseName: did.name, exerciseId: did.id, sets: [] } }],
    }) as unknown as WorkoutSession;
  const tbar = { name: "T-Bar Row", id: "tbar" };
  const from = { name: "High Row", exerciseId: "hr" };

  it("finds T-Bar Row after three Back days of it, on either of the split's Back days", () => {
    expect(usualSwap([session(3, tbar), session(2, tbar), session(1, tbar)], "p", from)).toEqual({ name: "T-Bar Row", exerciseId: "tbar" });
  });

  it("not after two, a mixed run, a day they did High Row, or another split's workouts", () => {
    expect(usualSwap([session(2, tbar), session(1, tbar)], "p", from)).toBeNull();
    expect(usualSwap([session(3, tbar), session(2, { name: "Seated Row", id: "sr" }), session(1, tbar)], "p", from)).toBeNull();
    expect(usualSwap([session(3, tbar), session(2, { name: "High Row", id: "hr" }), session(1, tbar)], "p", from)).toBeNull();
    expect(usualSwap([session(3, tbar), session(2, tbar, "other"), session(1, tbar)], "p", from)).toBeNull();
  });
});
