import { describe, expect, it } from "vitest";
import { clearCell, setCellSets, tableCell, typeCell } from "./planTable";
import { cellTextIn, cellWordsIn } from "./planCell";
import { splitToPlan } from "./plan";
import { setLength } from "./programBuilder";
import { dayForWeek, type CoachProgram } from "./CoachProgram";
import { programWeekSession } from "./programDaySession";
import type { StrengthBlockData } from "./workout";

const base: CoachProgram = setLength(splitToPlan({
  id: "p", name: "5/3/1", archived: false, createdAtMs: 0, updatedAtMs: 0, schedule: "weekdays",
  days: [{ id: "d1", orderIndex: 0, weekday: 1, blocks: [
    { type: "strength", id: "ohp", orderIndex: 0, exerciseName: "Overhead Press", targets: { sets: 3, reps: 5 } },
    { type: "strength", id: "chin", orderIndex: 1, exerciseName: "Chin-Up", targets: { sets: 5, reps: 8 } },
  ] }],
}), 4);

const ok = (r: ReturnType<typeof typeCell>) => { if (!r.ok) throw new Error(r.error); return r.program; };

describe("the plan table", () => {
  it("week 1 is typed, later weeks follow it", () => {
    expect(tableCell(base, "ohp", 1)).toMatchObject({ text: "3×5", typed: true });
    expect(tableCell(base, "ohp", 3)).toMatchObject({ text: "3×5", typed: false });
  });

  it("typing week 1 changes every week that hasn't its own", () => {
    const p = ok(typeCell(base, "ohp", 1, "5@65%, 5@75%, 5+@85%"));
    expect(tableCell(p, "ohp", 1)?.text).toBe("5 @ 65%, 5 @ 75%, 5+ @ 85%");
    expect(tableCell(p, "ohp", 2)).toMatchObject({ text: "5 @ 65%, 5 @ 75%, 5+ @ 85%", typed: false });
  });

  it("a later week keeps its own numbers, any number of sets, and the workout uses them", () => {
    const p = ok(typeCell(base, "chin", 4, "3x8"));
    expect(tableCell(p, "chin", 4)).toMatchObject({ text: "3×8", typed: true });
    expect(tableCell(p, "chin", 3)).toMatchObject({ text: "5×8", typed: false });
    const day = p.weeks[0]!.days[0]!;
    const w4 = dayForWeek(day, 4).blocks.find((b) => b.id === "chin");
    expect(w4?.type === "strength" && w4.sets.length).toBe(3);
    const s = programWeekSession(p, day, 4);
    const chin = s.blocks.find((b) => (b.data as StrengthBlockData).exerciseName === "Chin-Up")!.data as StrengthBlockData;
    expect(chin.sets.filter((x) => x.setType !== "warmup")).toHaveLength(3);
  });

  it("— is not this week: the exercise isn't in that week's workout", () => {
    const p = ok(typeCell(base, "ohp", 4, "—"));
    expect(tableCell(p, "ohp", 4)).toMatchObject({ text: "—", none: true, typed: true });
    expect(dayForWeek(p.weeks[0]!.days[0]!, 4).blocks.map((b) => b.id)).toEqual(["chin"]);
    expect(dayForWeek(p.weeks[0]!.days[0]!, 3).blocks.map((b) => b.id)).toEqual(["ohp", "chin"]);
  });

  it("clearing a week gives it back to week 1", () => {
    const typed = ok(typeCell(base, "chin", 2, "5x9"));
    const back = clearCell(typed, "chin", 2);
    expect(tableCell(back, "chin", 2)).toMatchObject({ text: "5×8", typed: false });
  });

  it("refuses what it can't read", () => {
    expect(typeCell(base, "ohp", 2, "5x")).toEqual({ ok: false, error: "Reps missing. Try 5x8 or 5x8-12." });
  });

  it("a row that starts later: — in week 1, then the week it starts", () => {
    const p = ok(typeCell(ok(typeCell(base, "chin", 1, "—")), "chin", 3, "3x5 @20"));
    expect([1, 2, 3, 4].map((w) => tableCell(p, "chin", w)?.text)).toEqual(["—", "—", "3×5 @ 20", "—"]);
    const day = (w: number) => dayForWeek(p.weeks.find((x) => x.weekNumber === w)!.days[0]!, w).blocks.map((b) => b.id);
    expect(day(1)).toEqual(["ohp"]);
    expect(day(3)).toEqual(["ohp", "chin"]);
  });

  it("keeps rest and tempo when the numbers change", () => {
    const withRest: CoachProgram = { ...base, weeks: base.weeks.map((w) => ({ ...w, days: w.days.map((d) => ({ ...d, blocks: d.blocks.map((b) => (b.type === "strength" ? { ...b, sets: b.sets.map((s) => ({ ...s, restSec: 180, tempo: "3-1-1-0" })) } : b)) })) })) };
    const p = ok(typeCell(withRest, "ohp", 1, "3x3 @85%"));
    expect(tableCell(p, "ohp", 1)?.sets.every((s) => s.restSec === 180 && s.tempo === "3-1-1-0")).toBe(true);
  });

  it("Per set keeps what the text can't say: set types, rest and tempo per set", () => {
    const sets = tableCell(base, "ohp", 2)!.sets.map((s, i) => ({ ...s, reps: 5, rpe: 7 + i, restSec: 120 + i * 30, setType: i === 2 ? ("dropset" as const) : s.setType }));
    const p = setCellSets(base, "ohp", 2, sets);
    const c = tableCell(p, "ohp", 2)!;
    expect(c.typed).toBe(true);
    expect(c.sets.map((s) => [s.rpe, s.restSec, s.setType])).toEqual([[7, 120, "normal"], [8, 150, "normal"], [9, 180, "dropset"]]);
    expect(tableCell(p, "ohp", 3)?.typed).toBe(false);
  });
});

import { fillWeeks } from "./planTable";
describe("fill the weeks", () => {
  it("5/3/1: every week's sets, the deload, and work from 90%", () => {
    const p = fillWeeks(base, "ohp", "wave531");
    expect(p.workFromPct).toBe(90);
    expect([1, 2, 3, 4].map((w) => tableCell(p, "ohp", w)?.text)).toEqual(["5 @ 65%, 5 @ 75%, 5+ @ 85%", "3 @ 70%, 3 @ 80%, 3+ @ 90%", "5 @ 75%, 3 @ 85%, 1+ @ 95%", "5 @ 40%, 5 @ 50%, 5 @ 60%"]);
  });

  it("add weight each week: the row's rule, later weeks back to it", () => {
    const typed = fillWeeks(base, "ohp", "wave531");
    const p = fillWeeks(typed, "ohp", "linear");
    const row = p.weeks[0]!.days[0]!.blocks.find((b) => b.id === "ohp");
    expect(row?.type === "strength" && row.rule).toEqual({ kind: "linear", stepKg: 2.5 });
    expect(tableCell(p, "ohp", 3)?.typed).toBe(false);
    expect(tableCell(p, "ohp", 1)?.text).toBe("5 @ 65%, 5 @ 75%, 5+ @ 85%");
  });

  it("a retyped cell drops what it no longer says (round 2 marks)", () => {
    const p = ok(typeCell(ok(typeCell(base, "chin", 2, "3x10/side +2 drops")), "chin", 2, "3x10"));
    const c = tableCell(p, "chin", 2)!;
    expect(c.text).toBe("3×10");
    expect(c.sets.some((s) => s.perSide || s.setType === "dropset")).toBe(false);
  });
});

describe("a cell in the person's unit", () => {
  it("is typed and edited in lb, stored in kg", () => {
    const p = ok(typeCell(base, "ohp", 1, "3x5 @135", "lbs"));
    const c = tableCell(p, "ohp", 1)!;
    expect(c.sets[0]!.weight).toBeCloseTo(61.2, 1);
    expect(cellTextIn(c.sets, "lbs")).toBe("3×5 @ 135");
    expect(cellWordsIn(c.sets, "kg")).toEqual(["3 × 5 @ 61.25 kg"]);
  });
});
