import { describe, expect, it } from "vitest";
import { getExerciseHistory } from "./getExerciseHistory";
import { createSession, addExercise, addSet, finishSession } from "../../domain/workout";
import type { WorkoutSession } from "../../domain/workout";
import type { ProgressionDeps } from "./deps";

function deps(sessions: WorkoutSession[]): Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo"> {
  return {
    workoutRepo: { listAllSessions: async () => sessions, listRecentSessions: async () => sessions },
    exerciseRepo: { getById: async () => null, getByName: async () => null },
  } as unknown as Pick<ProgressionDeps, "workoutRepo" | "exerciseRepo">;
}

describe("getExerciseHistory", () => {
  it("records sessionPosition 0 when the exercise is done first", async () => {
    let s = createSession(1000);
    s = addExercise(s, { exerciseName: "Bench" });
    s = addSet(s, s.blocks[0]!.id, { weight: 100, reps: 5 });
    s = finishSession(s, 2000);

    const { history } = await getExerciseHistory({ name: "Bench" }, deps([s]));
    expect(history[0]!.sessionPosition).toBe(0);
  });

  it("records the actual position when other exercises come first", async () => {
    let s = createSession(1000);
    s = addExercise(s, { exerciseName: "Squat" });
    s = addSet(s, s.blocks[0]!.id, { weight: 120, reps: 5 });
    s = addExercise(s, { exerciseName: "Leg press" });
    s = addSet(s, s.blocks[1]!.id, { weight: 150, reps: 8 });
    s = addExercise(s, { exerciseName: "Bench" });
    s = addSet(s, s.blocks[2]!.id, { weight: 100, reps: 5 });
    s = finishSession(s, 2000);

    const { history } = await getExerciseHistory({ name: "Bench" }, deps([s]));
    expect(history[0]!.sessionPosition).toBe(2);
  });

  it("excludes sessions the exercise wasn't performed in, without throwing on the position lookup", async () => {
    let s = createSession(1000);
    s = addExercise(s, { exerciseName: "Squat" });
    s = addSet(s, s.blocks[0]!.id, { weight: 120, reps: 5 });
    s = finishSession(s, 2000);

    const { history } = await getExerciseHistory({ name: "Bench" }, deps([s]));
    expect(history).toHaveLength(0);
  });

  it("leaves out sets planned lighter on purpose, unless every set counts", async () => {
    let s = createSession(1000);
    s = addExercise(s, { exerciseName: "Bench" });
    s = addSet(s, s.blocks[0]!.id, { weight: 100, reps: 5 });
    s = addSet(s, s.blocks[0]!.id, { weight: 70, reps: 8 });
    s = { ...s, blocks: s.blocks.map((b) => ({ ...b, data: { ...(b.data as object), sets: (b.data as { sets: { weight: number }[] }).sets.map((x) => (x.weight === 70 ? { ...x, lighter: { pct: 70, fromKg: 100 } } : x)) } })) };
    s = finishSession(s, 2000);

    const { history } = await getExerciseHistory({ name: "Bench" }, deps([s]));
    expect(history[0]!.sets.map((x) => x.weight)).toEqual([100]);
    const all = await getExerciseHistory({ name: "Bench" }, deps([s]), { includeExcluded: true });
    expect(all.history[0]!.sets).toHaveLength(2);
  });

  it("leaves out a deload week's workout, keeps a Find your weights week, and marks deload sets when every set counts", async () => {
    const week = (kind: "deload" | "find" | "test", progression: "moves" | "pauses") => ({ number: 4, of: 5, kind, name: kind, progression });
    const at = (ms: number, kg: number, w?: ReturnType<typeof week>) => {
      let s = createSession(ms);
      s = addExercise(s, { exerciseName: "Bench" });
      s = addSet(s, s.blocks[0]!.id, { weight: kg, reps: 5 });
      s = finishSession(s, ms + 1000);
      return w ? { ...s, source: { kind: "program" as const, parentId: "p", parentName: "P", dayId: "d", dayName: "Day 1", week: w } } : s;
    };
    const sessions = [at(1000, 100), at(10_000, 100, week("deload", "pauses")), at(20_000, 90, week("find", "pauses")), at(30_000, 102.5, week("test", "moves"))];

    const { history } = await getExerciseHistory({ name: "Bench" }, deps(sessions));
    expect(history.map((h) => h.sets[0]!.weight)).toEqual([100, 90, 102.5]);
    const all = await getExerciseHistory({ name: "Bench" }, deps(sessions), { includeExcluded: true });
    expect(all.history.map((h) => h.easierWeek ?? false)).toEqual([false, true, false, false]);
  });
});
