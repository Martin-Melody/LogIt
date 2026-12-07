import { describe, expect, it } from "vitest";
import { addSheet, readSheet } from "./planSheet";
import { tableCell } from "./planTable";
import { createCoachProgram } from "./CoachProgram";
import { setLength, templateOf } from "./programBuilder";

const PASTED = [
  "Day 1\tWk1\tWk2\tWk3\tWk4",
  "Back squat\t4x8 @70%\t4x8 @72.5%\t4x6 @77.5%\t3x5 @60%",
  "RDL\t3x10\t3x10\t3x8\t2x8",
  "Incline DB fly\t3x12 rpe8\t3x12 rpe8\t3x12 rpe9\t",
  "Day 2",
  "Bench\t5x5\t5x5\t5x5\t5x5",
].join("\n");

describe("paste from a spreadsheet", () => {
  it("reads days, the week header and every cell", () => {
    const s = readSheet(PASTED);
    expect(s.weeks).toBe(4);
    expect(s.days.map((d) => [d.name, d.rows.map((r) => r.wrote)])).toEqual([["Day 1", ["Back squat", "RDL", "Incline DB fly"]], ["Day 2", ["Bench"]]]);
    expect(s.days[0]!.rows[2]!.cells).toEqual(["3x12 rpe8", "3x12 rpe8", "3x12 rpe9", ""]);
    expect(s.errors).toBe(0);
  });

  it("says which cells it can't read", () => {
    const s = readSheet("Squat\t5x\t5x5\nCurl\t\t3x10");
    expect(s.errors).toBe(2);
    expect(s.days[0]!.rows[0]!.errors[0]).toMatch(/Reps missing/);
    expect(s.days[0]!.rows[1]!.errors[0]).toMatch(/Week 1 is empty/);
  });

  it("without tabs, two spaces separate cells", () => {
    expect(readSheet("Squat  3x5  3x5\nBench  3x8  3x8").days[0]!.rows.map((r) => r.cells)).toEqual([["3x5", "3x5"], ["3x8", "3x8"]]);
  });

  it("adds the days to the plan: week 1 the base, later weeks what differs, a blank week not this week", () => {
    const p = addSheet(setLength(createCoachProgram("Hypertrophy block"), 8), readSheet(PASTED), (w) => ({ name: w === "Back squat" ? "Squat" : w === "RDL" ? "Romanian Deadlift" : w }));
    expect(p.weeks).toHaveLength(4);
    const days = templateOf(p).days;
    expect(days.map((d) => d.name)).toEqual(["Day 1", "Day 2"]);
    const [squat, rdl, fly] = days[0]!.blocks;
    expect(squat).toMatchObject({ exerciseName: "Squat" });
    expect(tableCell(p, squat!.id, 1)?.text).toBe("4×8 @ 70%");
    expect(tableCell(p, squat!.id, 3)).toMatchObject({ text: "4×6 @ 77.5%", typed: true });
    expect(tableCell(p, rdl!.id, 2)).toMatchObject({ text: "3×10", typed: false });
    expect(tableCell(p, fly!.id, 4)).toMatchObject({ none: true });
  });
});
