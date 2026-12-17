import { describe, expect, it } from "vitest";
import { workoutLine } from "./workoutsApi";

describe("workoutLine", () => {
  it("details the first lift in the reader's unit and names the rest", () => {
    const w = { exercises: [{ name: "Deadlift", sets: 3, weight: 110, reps: 5 }, { name: "Row", sets: 3, weight: 60, reps: 8 }, { name: "Pull-up", sets: 3, weight: null, reps: 6 }] };
    expect(workoutLine(w, "kg")).toBe("Deadlift 3 × 5 · 110 kg, Row, Pull-up");
    expect(workoutLine(w, "lbs")).toMatch(/^Deadlift 3 × 5 · 24\d(\.\d)? lb, Row, Pull-up$/);
  });

  it("says sets when there are no reps (a hold)", () => {
    expect(workoutLine({ exercises: [{ name: "Plank", sets: 1, weight: null, reps: null }] }, "kg")).toBe("Plank 1 set");
  });
});
