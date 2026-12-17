import { describe, expect, it } from "vitest";
import { cheeredText, workoutCardJson, workoutLine } from "./workoutsApi";

describe("workoutLine", () => {
  it("details the first lift in the reader's unit and names the rest", () => {
    const w = { exercises: [{ name: "Deadlift", sets: 3, weight: 110, reps: 5 }, { name: "Row", sets: 3, weight: 60, reps: 8 }, { name: "Pull-up", sets: 3, weight: null, reps: 6 }] };
    expect(workoutLine(w, "kg")).toBe("Deadlift 3 × 5 · 110 kg, Row, Pull-up");
    expect(workoutLine(w, "lbs")).toMatch(/^Deadlift 3 × 5 · 24\d(\.\d)? lb, Row, Pull-up$/);
  });

  it("says sets when there are no reps (a hold)", () => {
    expect(workoutLine({ exercises: [{ name: "Plank", sets: 1, weight: null, reps: null }] }, "kg")).toBe("Plank 1 set");
  });

  it("shows a weighted push or carry with its load, whatever its place", () => {
    const w = { exercises: [{ name: "Bench Press", sets: 2, weight: 20, reps: 3 }, { name: "Sled Push", sets: 1, weight: 40, reps: null, distanceM: 20 }] };
    expect(workoutLine(w, "kg")).toBe("Bench Press 2 × 3 · 20 kg, Sled Push 40 kg × 20 m");
    const card = JSON.parse(workoutCardJson({ ...w, name: "Push", atMs: 1, duration: 0 } as never));
    expect(card.exercises[1]).toEqual({ name: "Sled Push", sets: 1, top: "40 kg × 20 m" });
  });

  it("names the cheered workout and its day", () => {
    const thu = Date.parse("2026-12-17T12:00:00Z");
    expect(cheeredText({ name: "Push", atMs: thu }, thu + 3600_000)).toBe("cheered your Push workout from Thursday");
    expect(cheeredText({ name: null, atMs: thu }, thu + 10 * 86_400_000)).toBe("cheered your workout from 17 Dec");
    expect(cheeredText(null, thu)).toBe("cheered your workout");
  });
});
