import { describe, expect, it } from "vitest";
import { liftGoalSeries, liftTrend, projectGoal } from "./goals";
import { exerciseHistoryFrom, liftStrengthNow } from "./exerciseHistory";
import type { WorkoutSession } from "./workout";

const WEEK = 7 * 86_400_000;
const squat = (at: number, weight: number, week?: { type: { kind: string } }): WorkoutSession => ({ id: `w${at}`, startedAtMs: at, endedAtMs: at + 3600_000,
  source: { kind: "split", parentId: "s", parentName: "UL", dayId: "d1", dayName: "Lower", ...(week ? { week } : {}) },
  blocks: [{ id: "x", type: "strength", orderIndex: 0, data: { exerciseName: "Squat", sets: [{ id: "s1", orderIndex: 0, reps: 5, weight, completed: true, setType: "normal" }] } }] } as unknown as WorkoutSession);

describe("liftTrend", () => {
  const now = Date.UTC(2026, 11, 11);
  const sessions = Array.from({ length: 8 }, (_, i) => squat(now - (8 - i) * WEEK, 40 + i * 2.5));

  it("is the goal chart's weekly gain and the strength estimate every plan reads, so the pages agree", () => {
    const t = liftTrend(sessions, "squat", now)!;
    const p = projectGoal(liftGoalSeries(exerciseHistoryFrom(sessions, { name: "Squat" }, { includeExcluded: true }), { weightKg: 999, reps: 1 }).points, { target: 999, nowMs: now, achieved: false, deadlineMs: null });
    expect(t.nowKg).toBeCloseTo(liftStrengthNow(sessions, "Squat", now)!, 1);
    expect(t.perWeekKg).toBeCloseTo(p.ratePerWeek!, 5);
    expect(t.perWeekKg).toBeGreaterThan(2.5);
  });

  it("stands still under four sessions, and is null with none", () => {
    expect(liftTrend(sessions.slice(0, 2), "Squat", now)).toEqual({ nowKg: 47.1, perWeekKg: 0 }); // 42.5 × 5 = 49.6, taken 5% lower after three weeks off
    expect(liftTrend([], "Squat", now)).toBeNull();
  });
});
