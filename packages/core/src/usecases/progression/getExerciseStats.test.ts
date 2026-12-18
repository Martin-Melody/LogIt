import { describe, expect, it } from "vitest";
import { getExerciseStats } from "./getExerciseStats";
import { createSession, addExercise, addSet, finishSession } from "../../domain/workout";
import type { WorkoutSession } from "../../domain/workout";
import type { ProgressionDeps } from "./deps";

function session(weight: number, reps: number, endedAtMs: number): WorkoutSession {
  let s = createSession(endedAtMs - 3_600_000);
  s = addExercise(s, { exerciseName: "Bench" });
  s = addSet(s, s.blocks[0]!.id, { weight, reps, setType: "normal" });
  return finishSession(s, endedAtMs);
}

function deps(history: WorkoutSession[], typed?: { weightKg: number; reps: number; enteredAtMs: number }): Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo" | "progressionRepo"> {
  return {
    workoutRepo: { listAllSessions: async () => history, listRecentSessions: async () => history },
    exerciseRepo: { getById: async () => null, getByName: async () => null },
    progressionRepo: {
      getExerciseSettings: async (key: string) =>
        typed && key === "bench" ? { key, exerciseName: "Bench", createdAtMs: 0, updatedAtMs: 0, startingLift: typed } : null,
    },
  } as unknown as Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo" | "progressionRepo">;
}

describe("getExerciseStats", () => {
  it("returns nulls/zeros with no history", async () => {
    const stats = await getExerciseStats({ name: "Bench" }, deps([]));
    expect(stats).toMatchObject({ bestSet: null, strongestSet: null, bestEstimated1RM: null, currentEstimateKg: null, totalSessions: 0, lastPerformedMs: null, beforeLogIt: null });
  });

  it("picks the heaviest working set as bestSet, and the highest estimated 1RM independently", async () => {
    const history = [
      session(100, 5, 1000), // e1RM ≈ 116.7
      session(120, 1, 2000), // heaviest set, e1RM = 120 (reps=1 case)
      session(90, 12, 3000), // e1RM = 90*(1+12/30) = 126 — highest e1RM despite lighter weight
    ];
    const stats = await getExerciseStats({ name: "Bench" }, deps(history));
    expect(stats.bestSet).toEqual({ weight: 120, reps: 1 });
    expect(stats.strongestSet).toEqual({ weight: 90, reps: 12 }); // "Best set" on screen: the most strength shown
    expect(stats.bestEstimated1RM).toBeCloseTo(126, 1);
    expect(stats.totalSessions).toBe(3);
    expect(stats.lastPerformedMs).toBe(3000);
  });

  describe("a best lift typed in at setup (round 30, call C)", () => {
    const DAY = 86_400_000;
    const now = Date.now();

    it("is the best set and the estimate before anything is logged", async () => {
      const stats = await getExerciseStats({ name: "Bench" }, deps([], { weightKg: 140, reps: 5, enteredAtMs: now - DAY }));
      expect(stats).toMatchObject({ bestSet: { weight: 140, reps: 5 }, strongestSet: { weight: 140, reps: 5 }, bestSetBeforeLogIt: true, strongestSetBeforeLogIt: true, estimateBeforeLogIt: true, totalSessions: 0, strongestInLogIt: null });
      expect(stats.currentEstimateKg).toBeCloseTo(140 * (1 + 5 / 30), 1);
      expect(stats.bestEstimated1RM).toBeCloseTo(stats.currentEstimateKg!, 1);
    });

    it("counts reps left in the best estimate, as the plan does", async () => {
      const set = { id: "s", orderIndex: 0, reps: 5, weight: 100, completed: true, setType: "normal", rpe: 8 };
      const s = { ...session(100, 5, now - DAY) } as ReturnType<typeof session>;
      (s.blocks[0]!.data as { sets: unknown[] }).sets = [set];
      const stats = await getExerciseStats({ name: "Bench" }, deps([s]));
      expect(stats.bestEstimated1RM).toBeCloseTo(100 * (1 + 7 / 30), 1);
      expect(stats.bestEstimated1RM).toBeCloseTo(stats.currentEstimateKg!, 1);
    });

    it("stays the record and the estimate over a lighter logged set", async () => {
      const stats = await getExerciseStats({ name: "Bench" }, deps([session(112.5, 6, now - DAY)], { weightKg: 140, reps: 5, enteredAtMs: now - 3 * DAY }));
      expect(stats).toMatchObject({ bestSet: { weight: 140, reps: 5 }, bestSetBeforeLogIt: true, estimateBeforeLogIt: true, totalSessions: 1 });
      expect(stats.strongestInLogIt).toMatchObject({ weight: 112.5, reps: 6 });
      expect(stats.lastPerformedMs).toBe(now - DAY);
    });

    it("gives way to a logged set that beats it", async () => {
      const stats = await getExerciseStats({ name: "Bench" }, deps([session(145, 3, now - DAY)], { weightKg: 140, reps: 5, enteredAtMs: now - 3 * DAY }));
      expect(stats).toMatchObject({ bestSet: { weight: 145, reps: 3 }, bestSetBeforeLogIt: false });
      // 140 × 5 still shows more strength than 145 × 3.
      expect(stats.strongestSetBeforeLogIt).toBe(true);
    });

    it("leaves the estimate to logged sets once four sessions have come after it", async () => {
      const history = [4, 3, 2, 1].map((d) => session(100, 5, now - d * DAY));
      const stats = await getExerciseStats({ name: "Bench" }, deps(history, { weightKg: 140, reps: 5, enteredAtMs: now - 10 * DAY }));
      expect(stats.estimateBeforeLogIt).toBe(false);
      expect(stats.currentEstimateKg).toBeCloseTo(100 * (1 + 5 / 30), 1);
      expect(stats.bestSetBeforeLogIt).toBe(true);
    });
  });
});

describe("getExerciseStats on an assisted lift", () => {
  it("the best set is the least assistance", async () => {
    const d = deps([session(20, 8, 1_000_000), session(30, 8, 2_000_000)]);
    (d.exerciseRepo as never as { getByName: () => Promise<unknown> }).getByName = async () => ({ exerciseType: "assisted" });
    expect((await getExerciseStats({ name: "Bench" }, d)).bestSet).toEqual({ weight: 20, reps: 8 });
  });
});
