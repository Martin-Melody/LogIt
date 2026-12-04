import { describe, expect, it } from "vitest";
import { planWeek, stalledLift } from "./weekPlanner";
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
