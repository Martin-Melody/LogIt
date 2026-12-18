import { describe, expect, it } from "vitest";
import type { CoachProgram, ProgramDay } from "./CoachProgram";
import { clientWeek, dayDoneWord, workoutLedger } from "./clientWeek";
import type { WorkoutSession } from "./workout";

const DAY = 86_400_000;
const START = Date.UTC(2026, 10, 2);
const days: ProgramDay[] = [
  { id: "a", orderIndex: 0, name: "Upper", weekday: 1, blocks: [{ type: "strength", id: "bench", orderIndex: 0, exerciseName: "Bench", sets: [{ id: "s", orderIndex: 0, setType: "normal", reps: 8, weight: 60 }] }] },
  { id: "b", orderIndex: 1, name: "Lower", weekday: 4, blocks: [{ type: "strength", id: "squat", orderIndex: 0, exerciseName: "Squat", sets: [] }, { type: "cardio", id: "bike", orderIndex: 1, activityName: "Bike" }] },
];
const program: CoachProgram = {
  id: "p", name: "P", lengthWeeks: 2, startMode: "manual", clientStartedAtMs: START, archived: false, createdAtMs: 0, updatedAtMs: 0,
  weeks: [1, 2].map((n) => ({ id: `w${n}`, weekNumber: n, days })),
};
const upper: WorkoutSession = {
  id: "s1", startedAtMs: START + DAY, endedAtMs: START + DAY + 40 * 60_000,
  source: { kind: "program", parentId: "p", parentName: "P", dayId: "a", dayName: "Upper", plan: [{ blockId: "x", type: "strength", name: "Bench", sets: [{ setType: "normal", reps: 8, weight: 60 }, { setType: "normal", reps: 8, weight: 60 }] }] },
  blocks: [{ id: "x", type: "strength", orderIndex: 0, data: { exerciseName: "Bench", sets: [
    { id: "1", setType: "normal", reps: 8, weight: 60, orderIndex: 0, completed: true },
    { id: "2", setType: "normal", reps: 6, weight: 62.5, orderIndex: 1, completed: true },
  ] } }],
};

describe("a client's week on the coach's phone", () => {
  it("days done and to come, against the plan", () => {
    const w = clientWeek(program, [upper], START + 2 * DAY)!;
    expect(w).toMatchObject({ weekNumber: 1, totalWeeks: 2, done: 1 });
    expect(w.days[0]!.done).toMatchObject({ setsDone: 2, setsTotal: 2, minutes: 40 });
    expect(w.days[1]).toMatchObject({ title: "Lower", weekday: 4, done: null, planned: "Squat, Bike" });
  });

  it("last week's workout doesn't count this week", () => {
    expect(clientWeek(program, [upper], START + 8 * DAY)!.done).toBe(0);
  });

  it("a repeating program in round 2 doesn't show round 1's workouts as done", () => {
    const again = { ...program, repeats: true } as CoachProgram;
    const w = clientWeek(again, [upper], START + 15 * DAY)!; // round 2, week 1
    expect(w).toMatchObject({ weekNumber: 1, done: 0 });
  });

  it("shows what the client moved or skipped, like their Home", () => {
    const moved = { ...program, clientWeekMoves: [{ week: 1, dayId: "a", to: 5 }, { week: 1, dayId: "b", to: null }] } as CoachProgram;
    const w = clientWeek(moved, [], START + 2 * DAY)!;
    expect(w.days[0]).toMatchObject({ weekday: 5, moved: true, skipped: false });
    expect(w.days[1]).toMatchObject({ skipped: true, missed: false });
  });

  it("a workout they started counts as done, and a program week begins on its start day", () => {
    const wed = START + 2 * DAY; // program started on a Wednesday
    const started = { ...upper, startedAtMs: wed + DAY, endedAtMs: null } as WorkoutSession;
    const p = { ...program, clientStartedAtMs: wed } as CoachProgram;
    const w = clientWeek(p, [started], wed + 2 * DAY)!; // Friday
    expect(w.days[0]).toMatchObject({ missed: false });
    expect(w.days[0]!.done).not.toBeNull();
    // Day b is on Thursday, the day after the start: gone by on Friday.
    expect(clientWeek(p, [], wed + 2 * DAY)!.days[1]).toMatchObject({ missed: true });
  });

  it("the last workout set against its plan", () => {
    expect(workoutLedger(upper)).toEqual([{ name: "Bench", plan: "2 × 8 · 60", done: "62.5 × 6", doneSub: "2 sets" }]);
  });
});

describe("dayDoneWord", () => {
  it("says Ended early when fewer sets than planned were done", () => {
    expect(dayDoneWord(3, 6)).toBe("Ended early");
    expect(dayDoneWord(6, 6)).toBe("Done");
    expect(dayDoneWord(0, 0)).toBe("Done");
  });
});
