import { describe, expect, it } from "vitest";
import { cardioMeasureOf, findBuiltinCardio } from "./cardioActivity";
import { lastCardioIntervals } from "./exerciseHistory";
import { createSession, type CardioInterval, type WorkoutSession } from "./workout";

// Round 30, Dev: a sled push is weight + distance, not minutes and km.
describe("weighted cardio", () => {
  it("Sled Push is weight and distance; unknown stored measures read as time and distance", () => {
    expect(findBuiltinCardio("sled push")?.measures).toBe("weight-distance");
    expect(cardioMeasureOf("weight-distance")).toBe("weight-distance");
    expect(cardioMeasureOf("time")).toBe("time");
    expect(cardioMeasureOf(undefined)).toBe("time-distance");
  });

  const iv = (i: number, over: Partial<CardioInterval>): CardioInterval => ({ id: `i${i}`, orderIndex: i, durationMs: null, distanceM: null, note: null, ...over });
  const sled = (id: string, endedAtMs: number | undefined, intervals: CardioInterval[]): WorkoutSession => ({
    ...createSession(1),
    id,
    endedAtMs,
    blocks: [{ id: `b${id}`, type: "cardio", orderIndex: 0, data: { activityName: "Sled Push", intervals } }],
  });

  it("last time is the latest finished workout's filled intervals, in order", () => {
    const sessions = [
      sled("old", 100, [iv(0, { weightKg: 60, distanceM: 20 })]),
      sled("new", 200, [iv(1, { weightKg: 90, distanceM: 20 }), iv(0, { weightKg: 80, distanceM: 20 }), iv(2, {})]),
      sled("draft", undefined, [iv(0, { weightKg: 120, distanceM: 20 })]),
    ];
    expect(lastCardioIntervals(sessions, " sled push ").map((x) => x.weightKg)).toEqual([80, 90]);
    expect(lastCardioIntervals(sessions, "Sled Push", "new").map((x) => x.weightKg)).toEqual([60]);
    expect(lastCardioIntervals(sessions, "Rowing")).toEqual([]);
  });
});
