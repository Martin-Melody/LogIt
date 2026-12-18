import { describe, expect, it } from "vitest";
import { personalRecordsFrom } from "./getPersonalRecords";
import type { WorkoutSession } from "@logit/core/domain/workout";

const squat = (weight: number, reps: number): WorkoutSession => ({
  id: "s1", startedAtMs: 1000, endedAtMs: 2000,
  blocks: [{ id: "b", type: "strength", orderIndex: 0, data: { exerciseName: "Squat", sets: [{ id: "x", weight, reps, completed: true, setType: "normal", orderIndex: 0 }] } }],
} as unknown as WorkoutSession);
const typed = { exerciseName: "Squat", weightKg: 180, reps: 1, enteredAtMs: 500 };

describe("personal records with a best lift typed at setup (round 30, Tom)", () => {
  it("is logged-only without it", () => {
    expect(personalRecordsFrom([squat(127.5, 5)])[0]).toMatchObject({ weight: 127.5, reps: 5 });
  });
  it("a lighter logged set isn't a record when he typed 180 x 1", () => {
    expect(personalRecordsFrom([squat(127.5, 5)], 8, [typed])).toEqual([{ exerciseName: "Squat", weight: 180, reps: 1, achievedAtMs: 500, beforeLogIt: true }]);
  });
  it("a heavier or equal logged set takes over", () => {
    expect(personalRecordsFrom([squat(185, 1)], 8, [typed])[0]).toMatchObject({ weight: 185 });
    expect(personalRecordsFrom([squat(185, 1)], 8, [typed])[0]!.beforeLogIt).toBeUndefined();
    expect(personalRecordsFrom([squat(180, 3)], 8, [typed])[0]).toMatchObject({ weight: 180, reps: 3 });
  });
  it("a typed lift with nothing logged still shows", () => {
    expect(personalRecordsFrom([], 8, [typed])).toHaveLength(1);
  });
});
