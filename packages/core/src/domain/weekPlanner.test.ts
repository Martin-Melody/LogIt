import { describe, expect, it } from "vitest";
import { planWeek, stalledLift, weekLifts, weekPlanFromPlugin, weekPlannerInput } from "./weekPlanner";
import type { WorkoutSplit } from "./WorkoutSplit";

const split = { id: "s", name: "UL", schedule: "weekdays", days: [
  { id: "d1", orderIndex: 0, weekday: 2, name: "Lower A", blocks: [{ id: "rdl", type: "strength", orderIndex: 0, exerciseName: "Romanian Deadlift", targets: { sets: 3 } }, { id: "lr", type: "strength", orderIndex: 1, exerciseName: "Lateral Raise", targets: { sets: 3 } }] },
  { id: "d2", orderIndex: 1, weekday: 5, name: "Lower B", blocks: [{ id: "lc", type: "strength", orderIndex: 0, exerciseName: "Leg Curl", targets: { sets: 3 } }, { id: "clr", type: "strength", orderIndex: 1, exerciseName: "Cable Lateral Raise", targets: { sets: 2 } }] },
] } as unknown as WorkoutSplit;
const musclesOf = (n: string) => (/deadlift|curl/i.test(n) ? ["hamstrings" as const] : /lateral/i.test(n) ? ["shoulders" as const] : undefined);

describe("the week planner (B30)", () => {
  it("adds sets to a muscle behind its aim, on its lifts' days", () => {
    const r = planWeek(split, new Map([["hamstrings", 6], ["shoulders", 10]]), musclesOf, { aims: (m) => (m === "hamstrings" ? { lo: 8, hi: 12 } : { lo: 8, hi: 12 }) });
    expect(r.changes).toEqual([expect.objectContaining({ muscle: "hamstrings", delta: 2, why: "Hamstrings, 6 of 8 last week" })]);
    expect(r.byKey).toEqual({ "d1|rdl": 1, "d2|lc": 1 });
  });
  it("offers to move a set off a stalled lift to one that's moving (B44)", () => {
    const s = stalledLift(split, [{ exerciseName: "Lateral Raise", status: "plateaued", statusDetail: "same 4 weeks" }, { exerciseName: "Cable Lateral Raise", status: "progressing", statusDetail: "+2 reps" }], musclesOf);
    expect(s).toMatchObject({ stuck: { name: "Lateral Raise" }, moving: { name: "Cable Lateral Raise" }, muscle: "shoulders" });
  });
});

describe("week planner plugins", () => {
  const lifts = weekLifts(split, musclesOf);
  it("gets the same facts LogIt's planner uses", () => {
    const input = weekPlannerInput(lifts, new Map([["hamstrings", 6]]), () => ({ lo: 8, hi: 12 }), 2, { number: 2, of: 5 });
    expect(input.lastWeek).toEqual({ hamstrings: 6, shoulders: 0 });
    expect(input.aims.hamstrings).toEqual({ lo: 8, hi: 12 });
    expect(input.lifts[0]).toEqual({ key: "d1|rdl", exercise: "Romanian Deadlift", day: "Tue", sets: 3, muscles: ["hamstrings"] });
  });
  it("keeps only what fits: lifts on the split, the cap a muscle, never under one set", () => {
    const r = weekPlanFromPlugin({ changes: [
      { muscle: "hamstrings", delta: 3, why: "More legs", at: ["d1|rdl", "d2|lc", "nope|x"] },
      { muscle: "shoulders", delta: -1, at: [{ key: "d2|clr" }] },
      { muscle: "made-up", delta: 1, at: ["d1|lr"] },
      { muscle: "shoulders", delta: 0, at: ["d1|lr"] },
    ] }, lifts, 1);
    expect(r.changes.map((c) => [c.muscle, c.delta, c.at.map((a) => a.key)])).toEqual([["hamstrings", 1, ["d1|rdl"]], ["shoulders", -1, ["d2|clr"]]]);
    expect(r.byKey).toEqual({ "d1|rdl": 1, "d2|clr": -1 });
    expect(weekPlanFromPlugin("nonsense", lifts, 2)).toEqual({ changes: [], byKey: {} });
  });
});
