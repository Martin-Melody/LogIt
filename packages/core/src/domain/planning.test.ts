import { describe, expect, it } from "vitest";
import { homeTop, monthCount, planningOn, shouldOfferPlanning } from "./planning";

describe("planningOn", () => {
  it("is on with an algorithm chosen, off with suggestions disabled (no config)", () => {
    expect(planningOn({ algorithmId: "logit-adaptive" })).toBe(true);
    expect(planningOn(null)).toBe(false);
  });
});

describe("homeTop", () => {
  it("shows Ready when you are only with planning off and no plan", () => {
    expect(homeTop({ planning: false, hasPlan: false })).toBe("ready");
    expect(homeTop({ planning: false, hasPlan: true })).toBe("plan");
    expect(homeTop({ planning: true, hasPlan: false })).toBe("plan");
    expect(homeTop({ planning: true, hasPlan: true })).toBe("plan");
  });
});

describe("shouldOfferPlanning", () => {
  const base = { planning: false, loggedWorkouts: 10, dismissed: false };
  it("offers after the tenth logged workout, once", () => {
    expect(shouldOfferPlanning({ ...base, loggedWorkouts: 9 })).toBe(false);
    expect(shouldOfferPlanning(base)).toBe(true);
    expect(shouldOfferPlanning({ ...base, dismissed: true })).toBe(false);
  });
  it("never when planning is on", () => {
    expect(shouldOfferPlanning({ ...base, planning: true })).toBe(false);
  });
});

describe("monthCount", () => {
  const at = (m: number, d: number) => new Date(2026, m, d, 10).getTime();
  const sess = (when: number, ...names: string[]) => ({ startedAtMs: when, endedAtMs: when + 1, blocks: names.map((n) => ({ type: "strength", data: { exerciseName: n } })) });
  it("counts this month's finished workouts and their different exercises", () => {
    const sessions = [sess(at(11, 18), "Deadlift", "Landmine Twist"), sess(at(11, 16), "Bench Press", "deadlift"), sess(at(10, 30), "Squat"), { ...sess(at(11, 17), "Row"), endedAtMs: null }];
    expect(monthCount(sessions, new Date(2026, 11, 20))).toEqual({ workouts: 2, exercises: 3 });
  });
});
