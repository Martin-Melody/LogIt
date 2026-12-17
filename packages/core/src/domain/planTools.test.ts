// Round 30 (Pat): "Weeks 3–8" keeps the progression step, repeat / copy a week, one day on two weekdays.
import { describe, expect, it } from "vitest";
import { runSets, tableCell, typeCell } from "./planTable";
import { splitToPlan } from "./plan";
import { addTwin, copyWeekTo, editTemplate, freeWeekday, repeatWeek, setDayWeekday, setLength, setWeekType, templateOf, twinsOf } from "./programBuilder";
import { dayForWeek, type CoachProgram, type ProgramStrength } from "./CoachProgram";
import { planExercise } from "./programPlan";
import { programToday } from "./programToday";
import { WEEK_TYPES } from "./weekTypes";

const plan = (rule: CoachProgram["rule"]): CoachProgram => ({
  ...setLength(splitToPlan({
    id: "p", name: "Strength base", archived: false, createdAtMs: 0, updatedAtMs: 0, schedule: "weekdays",
    days: [
      { id: "d1", orderIndex: 0, weekday: 1, name: "Squat focus", blocks: [{ type: "strength", id: "sq", orderIndex: 0, exerciseName: "Squat", targets: { sets: 3, reps: 5, weight: 100 } }] },
      { id: "d2", orderIndex: 1, weekday: 3, name: "Bench focus", blocks: [{ type: "strength", id: "bp", orderIndex: 0, exerciseName: "Bench Press", targets: { sets: 3, reps: 5, weight: 80 } }] },
    ],
  }), 8),
  rule,
});
const ok = (r: ReturnType<typeof typeCell>) => { if (!r.ok) throw new Error(r.error); return r.program; };
const kg = (p: CoachProgram, id: string) => planExercise(p, id).map((c) => c?.weight);

describe("a cell for this week or from here on", () => {
  it("Linear: just week 3 is as typed, the weeks after go back to the row's steps", () => {
    const p = ok(typeCell(plan({ kind: "linear", stepKg: 2.5 }), "sq", 3, "3x5 @110"));
    expect(kg(p, "sq")).toEqual([100, 102.5, 110, 107.5, 110, 112.5, 115, 117.5]);
  });

  it("Linear: weeks 3–8 start from the typed weight and keep the +2.5 a week", () => {
    const p = ok(typeCell(plan({ kind: "linear", stepKg: 2.5 }), "sq", 3, "3x5 @110", "kg", 8));
    expect(kg(p, "sq")).toEqual([100, 102.5, 110, 112.5, 115, 117.5, 120, 122.5]);
    expect(tableCell(p, "sq", 6)).toMatchObject({ typed: true });
  });

  it("Fixed: weeks 3–8 are the same numbers every week from there", () => {
    const p = ok(typeCell(plan({ kind: "fixed" }), "sq", 3, "4x5 @105", "kg", 8));
    expect(kg(p, "sq")).toEqual([100, 100, 105, 105, 105, 105, 105, 105]);
    expect(tableCell(p, "sq", 8)?.sets).toHaveLength(4);
    expect(tableCell(p, "sq", 2)?.sets).toHaveLength(3);
  });

  it("what the table shows: Linear's weight that week, and a deload's half the sets", () => {
    let p = plan({ kind: "linear", stepKg: 2.5 });
    p = setWeekType(p, 6, WEEK_TYPES.deload);
    const shown = (w: number) => runSets(p, "sq", w, tableCell(p, "sq", w)!);
    expect(shown(3).map((s) => s.weight)).toEqual([105, 105, 105]);
    // Week 6 pauses at week 5's 110 and halves the sets (3 → 2).
    expect(shown(6).map((s) => s.weight)).toEqual([110, 110]);
  });
});

describe("week tools", () => {
  it("repeat week 1: its copy is week 2 and the later weeks move back one, typed weeks with them", () => {
    let p = ok(typeCell(plan({ kind: "fixed" }), "sq", 1, "3x5 @95"));
    p = ok(typeCell(p, "sq", 2, "3x5 @97.5"));
    p = ok(typeCell(p, "sq", 4, "3x3 @110"));
    p = setWeekType(p, 6, WEEK_TYPES.deload);
    const r = repeatWeek(p, 1);
    expect(r.weeks).toHaveLength(9);
    expect(r.lengthWeeks).toBe(9);
    expect(kg(r, "sq").slice(0, 6)).toEqual([95, 95, 97.5, 95, 110, 95]);
    expect(r.weeks.find((w) => w.weekNumber === 7)?.type?.kind).toBe("deload");
    expect(new Set(r.weeks.map((w) => w.id)).size).toBe(9);
    // Same day and exercise ids in every week, so the phone and the builder still match them.
    expect(r.weeks.every((w) => w.days.map((d) => d.id).join() === "d1,d2")).toBe(true);
  });

  it("Linear: the repeated week plans the same weight, then the steps carry on", () => {
    const r = repeatWeek(plan({ kind: "linear", stepKg: 2.5 }), 2);
    expect(kg(r, "sq").slice(0, 5)).toEqual([100, 102.5, 102.5, 105, 107.5]);
    expect(r.weeks.find((w) => w.weekNumber === 3)).toMatchObject({ again: true });
  });

  it("repeating a typed week takes the typed numbers into its copy", () => {
    const p = repeatWeek(ok(typeCell(plan({ kind: "fixed" }), "sq", 3, "5x5 @100")), 3);
    expect(tableCell(p, "sq", 3)?.sets).toHaveLength(5);
    expect(tableCell(p, "sq", 4)?.sets).toHaveLength(5);
    expect(tableCell(p, "sq", 5)?.sets).toHaveLength(3);
  });

  it("copy to week: week 2's numbers become week 6's own", () => {
    const p = copyWeekTo(ok(typeCell(plan({ kind: "fixed" }), "sq", 2, "5x3 @120")), 2, 6);
    expect(tableCell(p, "sq", 6)).toMatchObject({ typed: true });
    expect(tableCell(p, "sq", 6)?.sets.map((s) => s.weight)).toEqual([120, 120, 120, 120, 120]);
    expect(tableCell(p, "sq", 5)?.sets).toHaveLength(3);
  });
});

describe("one day on two weekdays", () => {
  it("a twin is the same day under its own ids, in week order, and follows every change", () => {
    let p = addTwin(plan({ kind: "linear", stepKg: 2.5 }), "d1", 4, "pday_twin01");
    const days = templateOf(p).days.sort((a, b) => a.orderIndex - b.orderIndex);
    expect(days.map((d) => d.weekday)).toEqual([1, 3, 4]);
    const twin = days[2]!;
    expect(twin).toMatchObject({ sameAs: "d1", name: "Squat focus" });
    expect(twin.blocks[0]!.id).not.toBe("sq");
    p = ok(typeCell(p, "sq", 1, "5x5 @90"));
    const inWeek3 = p.weeks.find((w) => w.weekNumber === 3)!.days.find((d) => d.id === twin.id)!;
    expect((dayForWeek(inWeek3, 3).blocks[0] as ProgramStrength).sets).toHaveLength(5);
    // One progression: the twin plans the same numbers as the day it repeats.
    expect(kg(p, twin.blocks[0]!.id)).toEqual(kg(p, "sq"));
    expect(twinsOf(p, "d1").map((d) => d.weekday)).toEqual([4]);
  });

  it("Monday's done doesn't tick Thursday: each is its own day on the phone", () => {
    const p = { ...addTwin(plan({ kind: "fixed" }), "d1", 4, "pday_twin01"), startMode: "fixed-date" as const, startDateMs: new Date(2026, 11, 14).getTime() };
    const mon = { startedAtMs: new Date(2026, 11, 14, 9).getTime(), source: { kind: "program", parentId: "p", dayId: "d1" } };
    const t = programToday(p, [mon], new Date(2026, 11, 17, 9).getTime())!;
    expect(t.daysThisWeek).toBe(3);
    expect(t.doneThisWeek).toBe(1);
    expect(t.next?.day.id).toBe("d2");
  });

  it("removing the day takes its other weekdays with it; moving one keeps the week in order", () => {
    let p = addTwin(plan({ kind: "fixed" }), "d1", 4, "pday_twin01");
    p = setDayWeekday(p, "pday_twin01", 5);
    expect(templateOf(p).days.sort((a, b) => a.orderIndex - b.orderIndex).map((d) => d.weekday)).toEqual([1, 3, 5]);
    p = setDayWeekday(p, "pday_twin01", 2);
    expect(templateOf(p).days.sort((a, b) => a.orderIndex - b.orderIndex).map((d) => d.id)).toEqual(["d1", "pday_twin01", "d2"]);
    p = editTemplate(p, (w) => ({ ...w, days: w.days.filter((d) => d.id !== "d1") }));
    expect(p.weeks.every((w) => w.days.map((d) => d.id).join() === "d2")).toBe(true);
  });

  it("a free weekday for a copied day: the next one nobody is on", () => {
    const p = plan({ kind: "fixed" });
    expect(freeWeekday(p, 1)).toBe(2);
    expect(freeWeekday(p, 3)).toBe(4);
  });
});

describe("a missed day of a coach's program on Home", () => {
  it("is the one asked about, even when the first day in order is still ahead (week starting Tuesday)", () => {
    const p = { ...plan(undefined), clientStartedAtMs: Date.parse("2026-12-15T10:00:00") };
    const t = programToday(p, [], Date.parse("2026-12-19T10:00:00"))!;
    expect(t.next!.day.id).toBe("d2");
    expect(programToday(p, [], Date.parse("2026-12-15T12:00:00"))!.next!.day.id).toBe("d1"); // nothing missed: in order
  });
});
