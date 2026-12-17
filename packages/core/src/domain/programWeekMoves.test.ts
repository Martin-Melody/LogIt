import { describe, expect, it } from "vitest";
import type { CoachProgram, ProgramDay } from "./CoachProgram";
import { freeDatesForMove, parseMoves, setDayMove, weekdayOfDay } from "./programWeekMoves";
import { programDayDate, programToday } from "./programToday";

const DAY = 86_400_000;
const START = new Date("2026-11-16T00:00:00").getTime(); // a Monday
const strength = { type: "strength", id: "b", orderIndex: 0, exerciseName: "Bench", sets: [] } as unknown as ProgramDay["blocks"][number];
const day = (id: string, orderIndex: number, weekday: number): ProgramDay => ({ id, orderIndex, name: id, weekday, blocks: [strength] });
const program: CoachProgram = {
  id: "p", name: "Block", lengthWeeks: 2, startMode: "manual", clientStartedAtMs: START,
  weeks: [
    { id: "w1", weekNumber: 1, days: [day("Push", 0, 1), day("Pull", 1, 3), day("Legs", 2, 5)] },
    { id: "w2", weekNumber: 2, days: [day("Push2", 0, 1), day("Pull2", 1, 3)] },
  ],
  archived: false, createdAtMs: 0, updatedAtMs: 0,
};
const did = (dayId: string, atMs: number) => ({ startedAtMs: atMs, source: { kind: "program", parentId: "p", dayId } });
const sat = START + 5 * DAY + 10 * 3_600_000;

describe("a client's skip or move of a coach's day", () => {
  it("setDayMove keeps one entry a day and week, and puts it back", () => {
    const a = setDayMove(program, 1, "Pull", null);
    const b = setDayMove({ clientWeekMoves: a }, 1, "Pull", 4);
    expect(b).toEqual([{ week: 1, dayId: "Pull", to: 4 }]);
    expect(setDayMove({ clientWeekMoves: b }, 1, "Pull", undefined)).toEqual([]);
  });

  it("a skipped day isn't next, isn't done, and is listed", () => {
    const p = { ...program, clientWeekMoves: setDayMove(program, 1, "Pull", null) };
    const t = programToday(p, [did("Push", START + 9 * 3_600_000)], sat)!;
    expect(t.next?.day.id).toBe("Legs");
    expect(t.skipped?.map((d) => d.id)).toEqual(["Pull"]);
    expect(t).toMatchObject({ doneThisWeek: 1, daysThisWeek: 3, absWeek: 1 });
  });

  it("skipping the rest of the week goes on to next week; another week's skip doesn't count", () => {
    const rest = { ...program, clientWeekMoves: setDayMove({ clientWeekMoves: setDayMove(program, 1, "Pull", null) }, 1, "Legs", null) };
    expect(programToday(rest, [did("Push", START)], sat)!.next?.day.id).toBe("Push2");
    const other = { ...program, clientWeekMoves: setDayMove(program, 2, "Pull", null) };
    expect(programToday(other, [did("Push", START)], sat)!.next?.day.id).toBe("Pull");
  });

  it("a moved day is on its new weekday, and isn't missed until that has gone by", () => {
    const p = { ...program, clientWeekMoves: setDayMove(program, 1, "Pull", 6) };
    const pull = p.weeks[0]!.days[1]!;
    expect(weekdayOfDay(p, 1, pull)).toBe(6);
    expect(weekdayOfDay(p, 2, pull)).toBe(3);
    const t = programToday(p, [did("Push", START)], sat)!;
    const due = programDayDate(t.weekStartMs!, { weekday: weekdayOfDay(p, 1, pull) }, sat)!;
    expect(new Date(due.ms).getDay()).toBe(6);
    expect(due.missed).toBe(false);
  });

  it("offers the days from today on that no other day is on", () => {
    const free = freeDatesForMove(program, 1, program.weeks[0]!.days, "Pull", START, sat);
    expect(free.map((f) => f.weekday)).toEqual([6, 0]);
    const moved = { clientWeekMoves: setDayMove(program, 1, "Legs", 6) };
    expect(freeDatesForMove(moved, 1, program.weeks[0]!.days, "Pull", START, sat).map((f) => f.weekday)).toEqual([0]);
  });

  it("parseMoves drops what isn't a move", () => {
    expect(parseMoves([{ week: 1, dayId: "a", to: null }, { week: 0, dayId: "a", to: 1 }, { week: 1, dayId: "a", to: 9 }, "x"])).toEqual([{ week: 1, dayId: "a", to: null }]);
    expect(parseMoves(undefined)).toEqual([]);
  });
});
