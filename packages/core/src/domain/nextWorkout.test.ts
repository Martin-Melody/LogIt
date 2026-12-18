import { describe, expect, it } from "vitest";
import type { CoachProgram, ProgramDay } from "./CoachProgram";
import type { TrainingBlockTag } from "./trainingBlockTag";
import { nextWorkout } from "./nextWorkout";

const DAY = 86_400_000;
const START = new Date("2026-11-16T00:00:00").getTime(); // a Monday
const lift = (id: string, name: string, sets: number, reps: number, weight: number) => ({
  type: "strength", id, orderIndex: 0, exerciseName: name,
  sets: Array.from({ length: sets }, (_, i) => ({ id: `${id}${i}`, orderIndex: i, setType: "normal", reps, weight })),
}) as unknown as ProgramDay["blocks"][number];
const lower = (id: string): ProgramDay => ({ id, orderIndex: 0, name: "Lower", blocks: [lift("sq", "Squat", 4, 5, 67.5), lift("rdl", "Romanian Deadlift", 3, 8, 57.5)] });
const program = {
  id: "p", name: "Strength", lengthWeeks: 3, startMode: "manual", clientStartedAtMs: START,
  weeks: [
    { id: "w1", weekNumber: 1, days: [lower("d1")] },
    { id: "w2", weekNumber: 2, days: [lower("d2")], lighter: true },
    { id: "w3", weekNumber: 3, days: [lower("d3")] },
  ],
  archived: false, createdAtMs: 0, updatedAtMs: 0,
} as unknown as CoachProgram;
const back: TrainingBlockTag = {
  id: "t1", exerciseName: "Romanian Deadlift", startMs: START + 7 * DAY, endMs: START + 21 * DAY - 1,
  reason: "injury", note: "lower back tight", loadPct: 70, rampToFull: true, createdAtMs: 0,
} as TrainingBlockTag;

describe("the client's next workout on the coach's web (B62)", () => {
  it("is the deload's half the sets, and the lighter block's share on the lift it covers", () => {
    const n = nextWorkout(program, [], [back], "kg", START + 8 * DAY)!;
    expect(n.weekNumber).toBe(2);
    expect(n.rows[0]).toMatchObject({ name: "Squat", plan: "2 × 5 · 67.5 kg", why: expect.stringMatching(/^Deload: half the sets/) });
    expect(n.rows[1]).toMatchObject({ name: "Romanian Deadlift", plan: "2 × 8 · 40 kg", pct: 70 });
    expect(n.rows[1]!.why).toMatch(/^of 57\.5 kg · lower back tight · to /);
  });

  it("a day set on a weekday is dated that weekday, not today (round 30, Pat: Wednesday's Day B read Tuesday)", () => {
    const wed = { ...program, weeks: program.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ ...d, weekday: 3 })) })) } as CoachProgram;
    const tuesday = START + 1 * DAY + 10 * 3_600_000;
    const n = nextWorkout(wed, [], [], "kg", tuesday)!;
    expect(new Date(n.atMs).getDay()).toBe(3);
    expect(n.atMs).toBeGreaterThan(tuesday);
  });

  it("a day the client moved is dated on the day they moved it to", () => {
    const wed = { ...program, weeks: program.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ ...d, weekday: 3 })) })), clientWeekMoves: program.weeks[0]!.days.map((d) => ({ week: 1, dayId: d.id, to: 5 })) } as CoachProgram;
    const n = nextWorkout(wed, [], [], "kg", START + 1 * DAY + 10 * 3_600_000)!;
    expect(new Date(n.atMs).getDay()).toBe(5);
  });

  it("shows every week of a lift in a lighter block, building back", () => {
    const n = nextWorkout(program, [], [back], "kg", START + 8 * DAY)!;
    expect(n.weeks).toHaveLength(1);
    expect(n.weeks[0]!.cells.map((c) => [c.weekNumber, c.gets, c.pct])).toEqual([
      [2, "40 × 8 · 2 sets", 70],
      [3, "47.5 × 8", 85],
    ]);
  });

  it("is the next week's first day once this week is done, and nothing without a running program", () => {
    const done = [{ startedAtMs: START + DAY, endedAtMs: START + DAY + 3600_000, source: { kind: "program", parentId: "p", dayId: "d1" }, blocks: [] }];
    expect(nextWorkout(program, done as never, [], "kg", START + 2 * DAY)).toMatchObject({ weekNumber: 2, atMs: START + 7 * DAY });
    expect(nextWorkout({ ...program, clientStartedAtMs: undefined }, [], [], "kg", START)).toBeNull();
  });

  it("shows what they lifted in a week gone by, and the deload alongside the lighter share", () => {
    const rdl = { id: "x", type: "strength", orderIndex: 0, data: { exerciseName: "Romanian Deadlift", sets: [{ id: "s", orderIndex: 0, reps: 8, weight: 55, completed: true, setType: "normal" }] } };
    const done = [{ id: "s1", startedAtMs: START + DAY, endedAtMs: START + DAY + 3600_000, source: { kind: "program", parentId: "p", dayId: "d1" }, blocks: [rdl] }];
    const n = nextWorkout(program, done as never, [{ ...back, startMs: START }], "kg", START + 2 * DAY)!;
    expect(n.weeks[0]!.cells[0]).toMatchObject({ weekNumber: 1, gets: "55 × 8" });
    expect(n.rows[1]).toMatchObject({ pct: 80, tagId: "t1", why: expect.stringMatching(/Deload too$/) });
  });
});
