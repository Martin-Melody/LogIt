import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CoachProgram, ProgramDay } from "./CoachProgram";
import { programDayDate, programToday } from "./programToday";
import { getProgramProgress } from "./CoachProgram";

const DAY = 86_400_000;
const START = new Date("2026-11-16T00:00:00").getTime(); // a Monday
const strength = { type: "strength", id: "b", orderIndex: 0, exerciseName: "Bench", sets: [] } as unknown as ProgramDay["blocks"][number];
const day = (id: string, orderIndex: number): ProgramDay => ({ id, orderIndex, name: id, blocks: [strength] });
const program: CoachProgram = {
  id: "p", name: "Block", lengthWeeks: 2, startMode: "manual", clientStartedAtMs: START,
  weeks: [
    { id: "w1", weekNumber: 1, days: [day("Push", 0), day("Pull", 1), day("Legs", 2)] },
    { id: "w2", weekNumber: 2, days: [day("Push2", 0), day("Pull2", 1)] },
  ],
  archived: false, createdAtMs: 0, updatedAtMs: 0,
};
const did = (dayId: string, atMs: number) => ({ startedAtMs: atMs, source: { kind: "program", parentId: "p", dayId } });

describe("a coach's program on Home (decision D2)", () => {
  it("offers the first day of this program week not done yet", () => {
    const t = programToday(program, [did("Push", START + 9 * 3_600_000)], START + 2 * DAY)!;
    expect(t).toMatchObject({ weekNumber: 1, totalWeeks: 2, doneThisWeek: 1, daysThisWeek: 3, doneToday: [] });
    expect(t.next?.day.id).toBe("Pull");
  });

  it("knows a day was done today, and moves on to the next", () => {
    const t = programToday(program, [did("Push", START + 9 * 3_600_000)], START + 20 * 3_600_000)!;
    expect(t.doneToday.map((d) => d.id)).toEqual(["Push"]);
    expect(t.next?.day.id).toBe("Pull");
  });

  it("with the week done, the next week's first day on its start date", () => {
    const sessions = ["Push", "Pull", "Legs"].map((id, i) => did(id, START + i * DAY));
    const t = programToday(program, sessions, START + 4 * DAY)!;
    expect(t.next).toEqual({ day: expect.objectContaining({ id: "Push2" }), atMs: START + 7 * DAY });
  });

  it("isn't there before Start or after the last week", () => {
    expect(programToday({ ...program, clientStartedAtMs: undefined }, [], START)).toBeNull();
    expect(programToday(program, [], START + 15 * DAY)).toBeNull();
  });
});

describe("what's today and what's next on a plan by weekday (round 30 call A)", () => {
  const byDay = { ...program, weeks: program.weeks.map((w) => ({ ...w, days: w.days.map((d, i) => ({ ...d, weekday: [1, 3, 5][i] })) })) };

  it("a missed day is still the one offered, and says when it was (Pull · was Wed)", () => {
    const sat = START + 5 * DAY + 10 * 3_600_000;
    const t = programToday(byDay, [did("Push", START + 9 * 3_600_000)], sat)!;
    expect(t.next?.day.id).toBe("Pull");
    const when = programDayDate(t.weekStartMs!, t.next!.day, sat)!;
    expect(new Date(when.ms).getDay()).toBe(3);
    expect(when.missed).toBe(true);
    expect(programDayDate(t.weekStartMs!, byDay.weeks[0]!.days[2]!, sat)!.missed).toBe(true);
    expect(programDayDate(t.weekStartMs!, { weekday: undefined }, sat)).toBeNull();
  });

  it("a day still ahead isn't missed; next week's day is dated on its weekday", () => {
    const tue = START + DAY + 10 * 3_600_000;
    const t = programToday(byDay, [did("Push", START + 9 * 3_600_000)], tue)!;
    expect(programDayDate(t.weekStartMs!, t.next!.day, tue)).toEqual({ ms: START + 2 * DAY, missed: false });
    expect(programDayDate(START + 7 * DAY, { weekday: 3 }, tue)!.ms).toBe(START + 9 * DAY);
  });

  it("a start date in the future: nothing on Home until then (the split keeps it), week 1 day 1 on the day", () => {
    const future = { ...byDay, clientStartedAtMs: START + 7 * DAY };
    expect(getProgramProgress(future, START + 3 * DAY)).toEqual({ status: "scheduled", startsAtMs: START + 7 * DAY });
    expect(programToday(future, [], START + 3 * DAY)).toBeNull();
    const t = programToday(future, [], START + 7 * DAY + 3_600_000)!;
    expect(t).toMatchObject({ weekNumber: 1, doneThisWeek: 0 });
    expect(t.next?.day.id).toBe("Push");
  });
});

describe("program weeks over a clock change (Europe/Dublin)", () => {
  const prev = process.env.TZ;
  beforeAll(() => { process.env.TZ = "Europe/Dublin"; });
  afterAll(() => { process.env.TZ = prev; });
  const mar = new Date(2027, 2, 22).getTime(); // Mon; clocks go forward Sun 28 Mar
  const four: CoachProgram = { ...program, clientStartedAtMs: mar, weeks: [1, 2, 3, 4].map((n) => ({ id: `w${n}`, weekNumber: n, days: [day("Push", 0)] })) };

  it("Monday 5 April just after midnight is week 3, and the week starts at midnight", () => {
    const at = new Date(2027, 3, 5, 0, 30).getTime();
    expect(getProgramProgress(four, at)).toMatchObject({ status: "running", weekNumber: 3 });
    expect(programToday(four, [], at)!.weekStartMs).toBe(new Date(2027, 3, 5).getTime());
  });
});
