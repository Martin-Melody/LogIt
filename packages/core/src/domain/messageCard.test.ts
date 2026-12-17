import { describe, expect, it } from "vitest";
import { workoutCard, workoutPostBlocks, cardTitle, readCard, readGroupInvite, readStoryPhoto, readStoryQuote, recordCard } from "./messageCard";

describe("message cards", () => {
  it("reads a record and a workout, and nothing broken", () => {
    const r = readCard("PersonalRecord", recordCard({ exerciseName: "Squat", weight: 107.5, reps: 3, atMs: 1 }))!;
    expect(cardTitle(r)).toBe("Squat 107.5 kg × 3");
    // An lb lifter's 250 lb, stored as kg (round 30, Marcus: "113.39809249993702 kg × 6").
    const lb = readCard("PersonalRecord", recordCard({ exerciseName: "Squat", weight: 250 / 2.20462262, reps: 6, atMs: 1 }))!;
    expect(cardTitle(lb, "lbs")).toBe("Squat 250 lb × 6");
    const w = readCard("WorkoutSession", JSON.stringify({ name: "Lower A", duration: 52 * 60_000, exercises: [{ name: "Squat", sets: 4 }] }))!;
    expect(cardTitle(w)).toBe("Lower A · 52 min · 1 exercise");
    expect(readCard("WorkoutSession", "not json")).toBeNull();
    expect(readCard("Algorithm", "{}")).toBeNull();
    expect(readCard("PersonalRecord", "{}")).toBeNull();
  });

  it("reads a story reply's quote, and nothing once the story has gone", () => {
    const q = JSON.stringify({ storyId: "s1", type: "PersonalRecord", data: { exerciseName: "Squat", weight: 110, reps: 3 }, expiresAtMs: 1 });
    expect(cardTitle(readStoryQuote(q)!)).toBe("Squat 110 kg × 3");
    expect(readStoryQuote(JSON.stringify({ storyId: "s1" }))).toBeNull(); // still sending
    expect(readStoryQuote(null)).toBeNull();
  });

  it("reads a photo story's quoted photo, with or without a card", () => {
    const q = JSON.stringify({ storyId: "s1", type: "", data: null, photoUrl: "/photos/abc", photoWidth: 900, photoHeight: 1600, expiresAtMs: 1 });
    expect(readStoryPhoto(q)).toEqual({ url: "/photos/abc", width: 900, height: 1600 });
    expect(readStoryQuote(q)).toBeNull();
    expect(readStoryPhoto(JSON.stringify({ storyId: "s1" }))).toBeNull();
  });

  it("reads a group invite, and nothing while it's still sending", () => {
    expect(readGroupInvite(JSON.stringify({ groupId: "g1", name: "Iron Club", kind: "Gym", members: 14 }))).toEqual({ groupId: "g1", name: "Iron Club", kind: "Gym", place: null, photoUrl: null, members: 14 });
    expect(readGroupInvite(JSON.stringify({ groupId: "g1" }))).toBeNull();
  });
});

describe("workoutPostBlocks", () => {
  it("keeps strength top sets and weighted distance blocks", () => {
    const set = (reps: number, weight: number) => ({ reps, weight, completed: true, setType: "normal" });
    const s = { blocks: [
      { id: "a", type: "strength", orderIndex: 0, data: { exerciseName: "Bench Press", sets: [set(3, 60), set(3, 60)] } },
      { id: "b", type: "cardio", orderIndex: 1, data: { activityName: "Sled Push", intervals: [{ id: "i", orderIndex: 0, durationMs: null, distanceM: 20, note: null, weightKg: 40 }] } },
    ] } as never;
    expect(workoutPostBlocks(s, "kg")).toEqual([
      { name: "Bench Press", sets: 2, top: "2 × 3 · 60 kg" },
      { name: "Sled Push", sets: 1, top: "40 kg × 20 m" },
    ]);
  });
});

describe("workoutCard", () => {
  it("counts a sled push as an exercise and says what it was", () => {
    const s = { name: "Push", startedAtMs: 0, endedAtMs: 60_000, blocks: [
      { id: "a", type: "strength", orderIndex: 0, data: { exerciseName: "Bench Press", sets: [{ reps: 3, weight: 20, completed: true, setType: "normal" }] } },
      { id: "b", type: "cardio", orderIndex: 1, data: { activityName: "Sled Push", intervals: [{ id: "i", orderIndex: 0, durationMs: null, distanceM: 20, note: null, weightKg: 40 }] } },
    ] } as never;
    const card = JSON.parse(workoutCard(s));
    expect(card.exercises).toHaveLength(2);
    expect(card.exercises[1]).toEqual({ name: "Sled Push", sets: 1, top: "40 kg × 20 m" });
  });
});
