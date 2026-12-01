import { describe, expect, it } from "vitest";
import { repRangesFromHistory } from "./repRangesFromHistory";
import type { WorkoutSession } from "../domain/workout";

const day = 86_400_000;
const session = (at: number, lift: string, reps: number[]) =>
  ({ id: `s${at}`, startedAtMs: at, endedAtMs: at + 1, blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: lift, sets: reps.map((r, i) => ({ id: `${i}`, orderIndex: i, setType: "normal", reps: r, weight: 50, completed: true })) } }] }) as unknown as WorkoutSession;

describe("an import keeps the lifter's own reps (21.39)", () => {
  it("each lift's usual reps, to two more", () => {
    const out = repRangesFromHistory([session(0, "Lat Pulldown", [10, 10, 10]), session(7 * day, "Lat Pulldown", [10, 10, 9]), session(7 * day, "Squat", [5, 5, 5])]);
    expect(out).toEqual([{ name: "Lat Pulldown", repRange: [10, 12] }, { name: "Squat", repRange: [5, 7] }]);
  });
  it("only the last six weeks count", () => {
    const out = repRangesFromHistory([session(0, "Bench", [12, 12, 12]), session(60 * day, "Bench", [6, 6, 6])]);
    expect(out).toEqual([{ name: "Bench", repRange: [6, 8] }]);
  });
});
